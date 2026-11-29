import type { AttributeValue } from "@aws-sdk/client-dynamodb";
import { dbItemExists } from "./dbItemExists.js";

export const stubsOutputExists = async (
  predicate: (output: AttributeValue) => boolean,
): Promise<true> => {
  return await dbItemExists(
    {
      TableName: "amc-StubsOutputsTable",
      IndexName: "AllItemsIndex",
      KeyConditionExpression: "allItemsId = :allItemsId",
      ExpressionAttributeValues: { ":allItemsId": "an_item" },
      ScanIndexForward: false,
    },
    (item) => {
      if (item["output"] === undefined) return false;
      return predicate(item["output"]);
    },
  );
};
