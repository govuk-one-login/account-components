import { expect } from "@playwright/test";
import { bdd } from "./fixtures.js";
import { getApiBaseUrl } from "../../utils/getApiBaseUrl.js";
import * as v from "valibot";
import { randomUUID } from "node:crypto";
import { dbItemExists } from "../../utils/dbItemExists.js";
import assert from "node:assert";

const { When } = bdd;

const lockoutsEndpointPath = "/lockouts";
const generateOTPEndpointPath = "/generate-otp";
const checkOTPEndpointPath = "/check-otp";

const Source = {
  "account-delete": "account-delete",
  "passkey-create": "passkey-create",
} as const;

const errorResponseSchema = v.object({
  code: v.number(),
});

const lockoutSchema = v.object({
  id: v.string(),
  lockedOutAt: v.number(),
  lockedOutUntil: v.number(),
  source: v.string(),
  type: v.string(),
});

const lockoutsResponseSchema = v.array(lockoutSchema);

const generateOTPResponseSchema = v.object({
  id: v.string(),
  otp: v.string(),
  expiresAt: v.number(),
  lockout: v.optional(lockoutSchema),
});

const checkOTPResponseSchema = v.object({
  id: v.string(),
  valid: v.boolean(),
  lockout: v.optional(lockoutSchema),
});

const defaultSource = Source["account-delete"];

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const baseQuery = (publicSubjectId: string) => ({
  IndexName: "PublicSubjectIdIndex",
  KeyConditionExpression: "publicSubjectId = :publicSubjectId",
  ExpressionAttributeValues: { ":publicSubjectId": publicSubjectId },
  ScanIndexForward: false,
});

const queryLockouts = (publicSubjectId: string) => ({
  ...baseQuery(publicSubjectId),
  TableName: "amc-Lockouts",
});

const getLockouts = async (
  publicSubjectId: string,
  params: Record<string, string>,
) => {
  const baseUrl = await getApiBaseUrl();
  const query = new URLSearchParams(params).toString();
  return fetch(`${baseUrl}${lockoutsEndpointPath}/${publicSubjectId}?${query}`);
};

const generateOTP = async (
  publicSubjectId: string,
  body: Record<string, unknown>,
) => {
  const baseUrl = await getApiBaseUrl();
  const res = await fetch(
    `${baseUrl}${generateOTPEndpointPath}/${publicSubjectId}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  expect(res.status).toBe(200);
  return v.parse(generateOTPResponseSchema, await res.json());
};

const checkOTP = async (
  publicSubjectId: string,
  body: Record<string, unknown>,
) => {
  const baseUrl = await getApiBaseUrl();
  const res = await fetch(
    `${baseUrl}${checkOTPEndpointPath}/${publicSubjectId}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  expect(res.status).toBe(200);
  return v.parse(checkOTPResponseSchema, await res.json());
};

When(
  "I run the lockouts endpoint scenario",
  async ({ scenarioData, $test }) => {
    const publicSubjectId = scenarioData.id;
    const otherPublicSubjectId = randomUUID();

    await $test.step("Invalid requests", async () => {
      const invalidRequests = [
        getLockouts(publicSubjectId, {}),
        getLockouts(publicSubjectId, { source: "invalid-source" }),
        getLockouts(publicSubjectId, {
          source: defaultSource,
          type: "invalid-type",
        }),
      ];

      for (const invalidRequest of await Promise.all(invalidRequests)) {
        expect(invalidRequest.status).toBe(400);
        const body = v.parse(errorResponseSchema, await invalidRequest.json());
        expect(body.code).toBe(1001);
      }
    });

    await $test.step(
      "No lockouts: returns empty array for public subject ID",
      async () => {
        const res = await getLockouts(publicSubjectId, {
          source: defaultSource,
        });
        expect(res.status).toBe(200);
        const body = v.parse(lockoutsResponseSchema, await res.json());
        expect(body).toEqual([]);
      },
    );

    const { lockout: firstGenerateOtpLockout } = await $test.step(
      "Generate OTP with lockoutDuration=5000 and maxAllowedBeforeLockout.count=1 to create TooManyOTPsRequested lockout",
      async () => {
        const before = Date.now();
        const body = await generateOTP(publicSubjectId, {
          source: defaultSource,
          lockoutDuration: 5000,
          maxAllowedBeforeLockout: { count: 1 },
        });
        const after = Date.now();
        expect(body.lockout).toBeDefined();
        expect(body.lockout?.source).toBe(defaultSource);
        expect(body.lockout?.type).toBe("TooManyOTPsRequested");
        expect(body.lockout?.lockedOutUntil).toBeGreaterThanOrEqual(
          before + 5000,
        );
        expect(body.lockout?.lockedOutUntil).toBeLessThanOrEqual(after + 5000);
        return body;
      },
    );

    await $test.step("Wait for lockouts GSI to update", () =>
      dbItemExists(queryLockouts(publicSubjectId), (item) => {
        assert.ok(firstGenerateOtpLockout);
        return v.safeParse(
          v.object({ id: v.literal(firstGenerateOtpLockout.id) }),
          item,
        ).success;
      }),
    );

    await $test.step(
      "Lockout not returned for different public subject ID",
      async () => {
        const res = await getLockouts(otherPublicSubjectId, {
          source: defaultSource,
        });
        expect(res.status).toBe(200);
        const body = v.parse(lockoutsResponseSchema, await res.json());
        expect(body).toEqual([]);
      },
    );

    await $test.step("Lockout not returned for different source", async () => {
      const res = await getLockouts(publicSubjectId, {
        source: Source["passkey-create"],
      });
      expect(res.status).toBe(200);
      const body = v.parse(lockoutsResponseSchema, await res.json());
      expect(body).toEqual([]);
    });

    await $test.step("Lockout returned with expected properties", async () => {
      const res = await getLockouts(publicSubjectId, {
        source: defaultSource,
      });
      expect(res.status).toBe(200);
      const body = v.parse(lockoutsResponseSchema, await res.json());
      expect(body).toHaveLength(1);
      expect(body[0]?.id).toBe(firstGenerateOtpLockout?.id);
      expect(body[0]?.source).toBe(defaultSource);
      expect(body[0]?.type).toBe("TooManyOTPsRequested");
      expect(body[0]?.lockedOutAt).toBe(firstGenerateOtpLockout?.lockedOutAt);
      expect(body[0]?.lockedOutUntil).toBe(
        firstGenerateOtpLockout?.lockedOutUntil,
      );
    });

    await $test.step("Wait for lockout to expire", () => sleep(6_000));

    await $test.step("Lockout not returned after expiry", async () => {
      const res = await getLockouts(publicSubjectId, {
        source: defaultSource,
      });
      expect(res.status).toBe(200);
      const body = v.parse(lockoutsResponseSchema, await res.json());
      expect(body).toEqual([]);
    });

    const { lockout: secondGenerateOtpLockout } = await $test.step(
      "Generate OTP with maxAllowedBeforeLockout.count=1 to create TooManyOTPsRequested lockout",
      async () => {
        const before = Date.now();
        const body = await generateOTP(publicSubjectId, {
          source: defaultSource,
          maxAllowedBeforeLockout: { count: 1 },
        });
        const after = Date.now();
        expect(body.lockout).toBeDefined();
        expect(body.lockout?.source).toBe(defaultSource);
        expect(body.lockout?.type).toBe("TooManyOTPsRequested");
        expect(body.lockout?.lockedOutUntil).toBeGreaterThanOrEqual(
          before + 900000,
        );
        expect(body.lockout?.lockedOutUntil).toBeLessThanOrEqual(
          after + 900000,
        );
        return body;
      },
    );

    await $test.step("Wait for lockouts GSI to update", () =>
      dbItemExists(queryLockouts(publicSubjectId), (item) => {
        assert.ok(secondGenerateOtpLockout);
        return v.safeParse(
          v.object({ id: v.literal(secondGenerateOtpLockout.id) }),
          item,
        ).success;
      }),
    );

    const { lockout: firstCheckOtpLockout } = await $test.step(
      "Check OTP with incorrect OTP and maxAllowedBeforeLockout.count=1 to create TooManyIncorrectOTPsEntered lockout",
      async () => {
        const before = Date.now();
        const body = await checkOTP(publicSubjectId, {
          otp: "XXXXXX",
          source: defaultSource,
          maxAllowedBeforeLockout: { count: 1 },
        });
        const after = Date.now();
        expect(body.lockout).toBeDefined();
        expect(body.lockout?.source).toBe(defaultSource);
        expect(body.lockout?.type).toBe("TooManyIncorrectOTPsEntered");
        expect(body.lockout?.lockedOutUntil).toBeGreaterThanOrEqual(
          before + 900000,
        );
        expect(body.lockout?.lockedOutUntil).toBeLessThanOrEqual(
          after + 900000,
        );
        return body;
      },
    );

    await $test.step("Wait for lockouts GSI to update", () =>
      dbItemExists(queryLockouts(publicSubjectId), (item) => {
        assert.ok(firstCheckOtpLockout);
        return v.safeParse(
          v.object({ id: v.literal(firstCheckOtpLockout.id) }),
          item,
        ).success;
      }),
    );

    await $test.step(
      "Both lockouts returned with expected properties",
      async () => {
        const res = await getLockouts(publicSubjectId, {
          source: defaultSource,
        });
        expect(res.status).toBe(200);
        const body = v.parse(lockoutsResponseSchema, await res.json());
        expect(body).toHaveLength(2);

        const otpsRequestedLockout = body.find(
          (l) => l.type === "TooManyOTPsRequested",
        );
        expect(otpsRequestedLockout).toBeDefined();
        expect(otpsRequestedLockout?.id).toBe(secondGenerateOtpLockout?.id);
        expect(otpsRequestedLockout?.source).toBe(defaultSource);
        expect(otpsRequestedLockout?.lockedOutAt).toBe(
          secondGenerateOtpLockout?.lockedOutAt,
        );
        expect(otpsRequestedLockout?.lockedOutUntil).toBe(
          secondGenerateOtpLockout?.lockedOutUntil,
        );

        const incorrectOtpsLockout = body.find(
          (l) => l.type === "TooManyIncorrectOTPsEntered",
        );
        expect(incorrectOtpsLockout).toBeDefined();
        expect(incorrectOtpsLockout?.id).toBe(firstCheckOtpLockout?.id);
        expect(incorrectOtpsLockout?.source).toBe(defaultSource);
        expect(incorrectOtpsLockout?.lockedOutAt).toBe(
          firstCheckOtpLockout?.lockedOutAt,
        );
        expect(incorrectOtpsLockout?.lockedOutUntil).toBe(
          firstCheckOtpLockout?.lockedOutUntil,
        );
      },
    );
  },
);
