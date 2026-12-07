import {
  oneYearInSeconds,
  type LockoutType,
  type Source,
} from "../../../../commons/utils/constants.js";
import * as v from "valibot";
import type { databaseItemWithLockouts } from "../../../../commons/utils/schemas.js";
import { lockoutsDatabaseItem } from "../../../../commons/utils/schemas.js";
import { randomUUID } from "node:crypto";
import { getDynamoDbClient } from "../../../../commons/utils/awsClient/dynamodbClient/index.js";
import type { AttributeValue } from "@aws-sdk/client-dynamodb";

type ItemSchemaBase = v.GenericSchema<
  v.InferOutput<typeof databaseItemWithLockouts>
>;
type Mode = "MostRecent" | "Consecutive" | "Any";
type ItemShouldContributeToLockout<ItemSchema extends ItemSchemaBase> = (
  item: v.InferOutput<ItemSchema>,
) => boolean;

const dynamoDbClient = getDynamoDbClient();

const queryAllItems = async ({
  tableName,
  publicSubjectIdGsiName,
  publicSubjectId,
  source,
}: {
  tableName: string;
  publicSubjectIdGsiName: string;
  publicSubjectId: string;
  source: Source;
}) => {
  const items: Record<string, AttributeValue>[] = [];
  let lastEvaluatedKey: Record<string, AttributeValue> | undefined = undefined;

  do {
    const response = await dynamoDbClient.query({
      TableName: tableName,
      IndexName: publicSubjectIdGsiName,
      KeyConditionExpression: "publicSubjectId = :publicSubjectId",
      FilterExpression: "#source = :source",
      ExpressionAttributeValues: {
        ":publicSubjectId": publicSubjectId,
        ":source": source,
      },
      ExpressionAttributeNames: {
        "#source": "source",
      },
      ScanIndexForward: false,
      ExclusiveStartKey: lastEvaluatedKey,
    });

    items.push(...(response.Items ?? []));
    lastEvaluatedKey = response.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  return items;
};

const waitForItem = async ({
  tableName,
  publicSubjectIdGsiName,
  publicSubjectId,
  source,
  waitForItemWithId,
}: {
  tableName: string;
  publicSubjectIdGsiName: string;
  publicSubjectId: string;
  source: Source;
  waitForItemWithId: string;
}) => {
  const deadline = Date.now() + 5000;
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  while (true) {
    const items = await queryAllItems({
      tableName,
      publicSubjectIdGsiName,
      publicSubjectId,
      source,
    });
    if (
      items.some(
        (item) =>
          v.safeParse(
            v.object({
              id: v.literal(waitForItemWithId),
            }),
            item,
          ).success,
      )
    )
      break;
    if (Date.now() >= deadline)
      throw new Error(`Timed out waiting for item ${waitForItemWithId}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
};

const getLockoutContributingItems = <ItemSchema extends ItemSchemaBase>({
  mode,
  validatedItems,
  itemShouldContributeToLockout,
  itemCountForLockout,
  window,
  now,
}: {
  mode: Mode;
  validatedItems: v.InferOutput<ItemSchema>[];
  itemShouldContributeToLockout: ItemShouldContributeToLockout<ItemSchema>;
  itemCountForLockout: number;
  window: number;
  now: number;
}) => {
  let lockoutContributingItems: v.InferOutput<ItemSchema>[] = [];

  const itemIsInWindow = (item: v.InferOutput<ItemSchema>) => {
    return item.createdAt > now - window;
  };

  if (mode === "MostRecent") {
    lockoutContributingItems = validatedItems
      .slice(0, itemCountForLockout)
      .filter(
        (item) => itemIsInWindow(item) && itemShouldContributeToLockout(item),
      );
  } else if (mode === "Consecutive") {
    for (const item of validatedItems) {
      if (
        !itemIsInWindow(item) ||
        lockoutContributingItems.length === itemCountForLockout
      ) {
        break;
      }
      if (itemShouldContributeToLockout(item)) {
        lockoutContributingItems.push(item);
      } else {
        lockoutContributingItems = [];
      }
    }
  } else {
    lockoutContributingItems = validatedItems
      .filter(
        (item) => itemIsInWindow(item) && itemShouldContributeToLockout(item),
      )
      .slice(0, itemCountForLockout);
  }

  return lockoutContributingItems;
};

export const maybeCreateLockout = async <ItemSchema extends ItemSchemaBase>({
  publicSubjectId,
  source,
  type,
  tableName,
  publicSubjectIdGsiName,
  itemSchema,
  itemShouldContributeToLockout,
  waitForItemWithId,
  itemCountForLockout = 6,
  window = 10800000,
  duration = 900000,
  mode = "MostRecent",
}: {
  publicSubjectId: string;
  source: Source;
  type: LockoutType;
  tableName: string;
  publicSubjectIdGsiName: string;
  itemSchema: ItemSchema;
  itemShouldContributeToLockout: ItemShouldContributeToLockout<ItemSchema>;
  waitForItemWithId?: string | undefined;
  itemCountForLockout?: number | undefined;
  window?: number | undefined;
  duration?: number | undefined;
  mode?: Mode;
}) => {
  const now = Date.now();

  if (waitForItemWithId !== undefined) {
    await waitForItem({
      tableName,
      publicSubjectIdGsiName,
      publicSubjectId,
      source,
      waitForItemWithId,
    });
  }

  const allItems = await queryAllItems({
    tableName,
    publicSubjectIdGsiName,
    publicSubjectId,
    source,
  });

  if (allItems.length < itemCountForLockout) return;

  const validatedItems = v.parse(v.array(itemSchema), allItems);
  const lockoutContributingItems = getLockoutContributingItems({
    mode,
    validatedItems,
    itemShouldContributeToLockout,
    itemCountForLockout,
    window,
    now,
  });

  if (lockoutContributingItems.length < itemCountForLockout) {
    return;
  }

  const lockout = v.parse(lockoutsDatabaseItem, {
    id: randomUUID(),
    publicSubjectId,
    lockedOutAt: now,
    lockedOutUntil: now + duration,
    source,
    type,
    keepUntil: now / 1000 + oneYearInSeconds,
  });

  await dynamoDbClient.transactWrite({
    TransactItems: [
      {
        Put: {
          TableName: process.env["LOCKOUTS_TABLE_NAME"],
          Item: lockout,
          ConditionExpression: "attribute_not_exists(id)",
        },
      },
      ...lockoutContributingItems.map((item) => ({
        Put: {
          TableName: tableName,
          Item: v.parse(itemSchema, {
            ...item,
            lockouts: [
              ...(item.lockouts ?? []),
              {
                type: type,
                id: lockout.id,
              },
            ],
          }),
          ConditionExpression: "attribute_exists(id)",
        },
      })),
    ],
  });

  return {
    id: lockout.id,
    lockedOutAt: lockout.lockedOutAt,
    lockedOutUntil: lockout.lockedOutUntil,
    source: lockout.source,
    type: lockout.type,
  };
};
