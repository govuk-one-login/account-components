import { expect } from "@playwright/test";
import { bdd } from "./fixtures.js";
import { getApiBaseUrl } from "../../utils/getApiBaseUrl.js";
import * as v from "valibot";
import { randomUUID } from "node:crypto";
import { dbItemExists } from "../../utils/dbItemExists.js";
import assert from "node:assert";

const { When } = bdd;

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
  return fetch(`${baseUrl}${checkOTPEndpointPath}/${publicSubjectId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
};

const defaultSource = Source["account-delete"];

const incorrectOtp = "XXXXXX";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const baseQuery = (publicSubjectId: string) => ({
  IndexName: "PublicSubjectIdIndex",
  KeyConditionExpression: "publicSubjectId = :publicSubjectId",
  ExpressionAttributeValues: { ":publicSubjectId": publicSubjectId },
  ScanIndexForward: false,
});

const queryOTPs = (publicSubjectId: string) => ({
  ...baseQuery(publicSubjectId),
  TableName: "amc-OTPs",
});

const queryOTPChecks = (publicSubjectId: string) => ({
  ...baseQuery(publicSubjectId),
  TableName: "amc-OTP-Checks",
});

const queryLockouts = (publicSubjectId: string) => ({
  ...baseQuery(publicSubjectId),
  TableName: "amc-Lockouts",
});

When(
  "I run the check OTP endpoint scenario",
  async ({ scenarioData, $test }) => {
    const publicSubjectId = scenarioData.id;
    const otherPublicSubjectId = randomUUID();

    await $test.step("Invalid requests", async () => {
      const invalidRequests = [
        checkOTP(publicSubjectId, {}),
        checkOTP(publicSubjectId, { otp: "123456" }),
        checkOTP(publicSubjectId, { source: defaultSource }),
        checkOTP(publicSubjectId, {
          otp: "123456",
          source: "invalid-source",
        }),
        checkOTP(publicSubjectId, {
          otp: "123456",
          source: defaultSource,
          lockoutDuration: 0,
        }),
        checkOTP(publicSubjectId, {
          otp: "123456",
          source: defaultSource,
          lockoutDuration: 1.5,
        }),
        checkOTP(publicSubjectId, {
          otp: "123456",
          source: defaultSource,
          maxAllowedBeforeLockout: { count: 0 },
        }),
        checkOTP(publicSubjectId, {
          otp: "123456",
          source: defaultSource,
          maxAllowedBeforeLockout: { count: 1.5 },
        }),
        checkOTP(publicSubjectId, {
          otp: "123456",
          source: defaultSource,
          maxAllowedBeforeLockout: { window: 0 },
        }),
        checkOTP(publicSubjectId, {
          otp: "123456",
          source: defaultSource,
          maxAllowedBeforeLockout: { window: 1.5 },
        }),
      ];

      for (const invalidRequest of await Promise.all(invalidRequests)) {
        expect(invalidRequest.status).toBe(400);
        const body = v.parse(errorResponseSchema, await invalidRequest.json());
        expect(body.code).toBe(1001);
      }
    });

    const { id: firstOtpCheckId } = await $test.step(
      "No OTPs: invalid OTP response",
      async () => {
        const res = await checkOTP(publicSubjectId, {
          otp: incorrectOtp,
          source: defaultSource,
        });
        expect(res.status).toBe(200);
        const body = v.parse(checkOTPResponseSchema, await res.json());
        expect(body.valid).toBe(false);
        expect(body.lockout).toBeUndefined();
        return body;
      },
    );

    await $test.step("Wait for OTP checks GSI to update", () =>
      dbItemExists(
        queryOTPChecks(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(firstOtpCheckId) }), item)
            .success,
      ),
    );

    const { otp, id: otpId } = await $test.step("Generate an OTP", async () =>
      generateOTP(publicSubjectId, {
        source: defaultSource,
      }),
    );

    await $test.step("Wait for OTPs GSI to update", () =>
      dbItemExists(
        queryOTPs(publicSubjectId),
        (item) => v.safeParse(v.object({ id: v.literal(otpId) }), item).success,
      ),
    );

    const { otp: otpDifferentSource, id: otpDifferentSourceId } =
      await $test.step("Generate an OTP with a different source", async () =>
        generateOTP(publicSubjectId, {
          source: Source["passkey-create"],
        }),
      );

    await $test.step("Wait for OTPs GSI to update", () =>
      dbItemExists(
        queryOTPs(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(otpDifferentSourceId) }), item)
            .success,
      ),
    );

    const { id: secondOtpCheckId } = await $test.step(
      "Wrong OTP: invalid OTP response",
      async () => {
        const res = await checkOTP(publicSubjectId, {
          otp: incorrectOtp,
          source: defaultSource,
        });
        expect(res.status).toBe(200);
        const body = v.parse(checkOTPResponseSchema, await res.json());
        expect(body.valid).toBe(false);
        expect(body.lockout).toBeUndefined();
        return body;
      },
    );

    await $test.step("Wait for OTP checks GSI to update", () =>
      dbItemExists(
        queryOTPChecks(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(secondOtpCheckId) }), item)
            .success,
      ),
    );

    const { id: thirdOtpCheckId, lockout: thirdOtpCheckLockout } =
      await $test.step(
        "Wrong OTP, maxAllowedBeforeLockout.count=2: invalid OTP response, creates lockout",
        async () => {
          const before = Date.now();
          const res = await checkOTP(publicSubjectId, {
            otp: incorrectOtp,
            source: defaultSource,
            lockoutDuration: 5000,
            maxAllowedBeforeLockout: { count: 2 },
          });
          const after = Date.now();
          expect(res.status).toBe(200);
          const body = v.parse(checkOTPResponseSchema, await res.json());
          expect(body.valid).toBe(false);
          expect(body.lockout?.source).toBe(defaultSource);
          expect(body.lockout?.type).toBe("TooManyIncorrectOTPsEntered");
          expect(body.lockout?.lockedOutUntil).toBeGreaterThanOrEqual(
            before + 5000,
          );
          expect(body.lockout?.lockedOutUntil).toBeLessThanOrEqual(
            after + 5000,
          );
          return body;
        },
      );

    await $test.step("Wait for OTP checks GSI and lockouts GSI to update", () =>
      Promise.all([
        dbItemExists(queryOTPChecks(publicSubjectId), (item) => {
          assert.ok(thirdOtpCheckLockout);
          return v.safeParse(
            v.object({
              id: v.literal(secondOtpCheckId),
              lockouts: v.tuple([
                v.object({
                  id: v.literal(thirdOtpCheckLockout.id),
                }),
              ]),
            }),
            item,
          ).success;
        }),
        dbItemExists(queryOTPChecks(publicSubjectId), (item) => {
          assert.ok(thirdOtpCheckLockout);
          return v.safeParse(
            v.object({
              id: v.literal(thirdOtpCheckId),
              lockouts: v.tuple([
                v.object({
                  id: v.literal(thirdOtpCheckLockout.id),
                }),
              ]),
            }),
            item,
          ).success;
        }),
        dbItemExists(queryLockouts(publicSubjectId), (item) => {
          assert.ok(thirdOtpCheckLockout);
          return v.safeParse(
            v.object({ id: v.literal(thirdOtpCheckLockout.id) }),
            item,
          ).success;
        }),
      ]),
    );

    const { otp: otpOtherSubject, id: otpOtherSubjectId } = await $test.step(
      "Generate an OTP for a different publicSubjectId",
      async () =>
        generateOTP(otherPublicSubjectId, {
          source: defaultSource,
        }),
    );

    await $test.step("Wait for OTPs GSI to update", () =>
      dbItemExists(
        queryOTPs(otherPublicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(otpOtherSubjectId) }), item)
            .success,
      ),
    );

    const { id: fourthOtpCheckId } = await $test.step(
      "Correct OTP for different publicSubjectId: successful response",
      async () => {
        const res = await checkOTP(otherPublicSubjectId, {
          otp: otpOtherSubject,
          source: defaultSource,
        });
        expect(res.status).toBe(200);
        const body = v.parse(checkOTPResponseSchema, await res.json());
        expect(body.valid).toBe(true);
        return body;
      },
    );

    await $test.step("Wait for OTP checks GSI and OTPs GSI to update", () =>
      Promise.all([
        dbItemExists(
          queryOTPChecks(otherPublicSubjectId),
          (item) =>
            v.safeParse(v.object({ id: v.literal(fourthOtpCheckId) }), item)
              .success,
        ),
        dbItemExists(
          queryOTPs(otherPublicSubjectId),
          (item) =>
            v.safeParse(
              v.object({
                id: v.literal(otpOtherSubjectId),
                used: v.literal(true),
              }),
              item,
            ).success,
        ),
      ]),
    );

    await $test.step("Correct OTP: locked out", async () => {
      const res = await checkOTP(publicSubjectId, {
        otp,
        source: defaultSource,
      });
      expect(res.status).toBe(403);
      const body = v.parse(errorResponseSchema, await res.json());
      expect(body.code).toBe(1002);
    });

    const { id: fifthOtpCheckId } = await $test.step(
      "Correct OTP for different source: successful response",
      async () => {
        const res = await checkOTP(publicSubjectId, {
          otp: otpDifferentSource,
          source: Source["passkey-create"],
        });
        expect(res.status).toBe(200);
        const body = v.parse(checkOTPResponseSchema, await res.json());
        expect(body.valid).toBe(true);
        return body;
      },
    );

    await $test.step(
      "Wait for OTP checks GSI and OTPs GSI to update and for lockout to expire",
      () =>
        Promise.all([
          dbItemExists(
            queryOTPChecks(publicSubjectId),
            (item) =>
              v.safeParse(v.object({ id: v.literal(fifthOtpCheckId) }), item)
                .success,
          ),
          dbItemExists(
            queryOTPs(publicSubjectId),
            (item) =>
              v.safeParse(
                v.object({
                  id: v.literal(otpDifferentSourceId),
                  used: v.literal(true),
                }),
                item,
              ).success,
          ),
          sleep(6_000),
        ]),
    );

    const { id: sixthOtpCheckId } = await $test.step(
      "Wrong OTP, maxAllowedBeforeLockout.count=2: invalid OTP response, does not consider unsuccessful checks which have already contributed to lockouts and so does not create lockout",
      async () => {
        const res = await checkOTP(publicSubjectId, {
          otp: incorrectOtp,
          source: defaultSource,
          maxAllowedBeforeLockout: { count: 2 },
        });
        expect(res.status).toBe(200);
        const body = v.parse(checkOTPResponseSchema, await res.json());
        expect(body.valid).toBe(false);
        expect(body.lockout).toBeUndefined();
        return body;
      },
    );

    await $test.step("Wait for OTP checks GSI to update", () =>
      dbItemExists(
        queryOTPChecks(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(sixthOtpCheckId) }), item)
            .success,
      ),
    );

    const { id: seventhOtpCheckId } = await $test.step(
      "Correct OTP: successful response",
      async () => {
        const res = await checkOTP(publicSubjectId, {
          otp,
          source: defaultSource,
        });
        expect(res.status).toBe(200);
        const body = v.parse(checkOTPResponseSchema, await res.json());
        expect(body.valid).toBe(true);
        return body;
      },
    );

    await $test.step("Wait for OTP checks GSI and OTPs GSI to update", () =>
      Promise.all([
        dbItemExists(
          queryOTPChecks(publicSubjectId),
          (item) =>
            v.safeParse(v.object({ id: v.literal(seventhOtpCheckId) }), item)
              .success,
        ),
        dbItemExists(
          queryOTPs(publicSubjectId),
          (item) =>
            v.safeParse(
              v.object({
                id: v.literal(otpId),
                used: v.literal(true),
              }),
              item,
            ).success,
        ),
      ]),
    );

    const { id: eighthOtpCheckId } = await $test.step(
      "Correct but used OTP, maxAllowedBeforeLockout.count=2: invalid OTP response, does not consider unsuccessful checks from before successful check and so does not create lockout",
      async () => {
        const res = await checkOTP(publicSubjectId, {
          otp,
          source: defaultSource,
          maxAllowedBeforeLockout: { count: 2 },
        });
        expect(res.status).toBe(200);
        const body = v.parse(checkOTPResponseSchema, await res.json());
        expect(body.valid).toBe(false);
        expect(body.lockout).toBeUndefined();
        return body;
      },
    );

    await $test.step("Wait for OTP checks GSI to update", () =>
      dbItemExists(
        queryOTPChecks(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(eighthOtpCheckId) }), item)
            .success,
      ),
    );

    const { otp: newOtp, id: newOtpId } = await $test.step(
      "Generate another OTP",
      async () =>
        generateOTP(publicSubjectId, {
          source: defaultSource,
        }),
    );

    await $test.step(
      "Wait for longer than next window and for OTPs GSI to update",
      () =>
        Promise.all([
          dbItemExists(
            queryOTPs(publicSubjectId),
            (item) =>
              v.safeParse(v.object({ id: v.literal(newOtpId) }), item).success,
          ),
          sleep(5_000),
        ]),
    );

    const { id: ninthOtpCheckId } = await $test.step(
      "Wrong OTP, maxAllowedBeforeLockout.count=2, maxAllowedBeforeLockout.window=4000: invalid OTP response, does not consider checks outside of window and so does not create lockout",
      async () => {
        const res = await checkOTP(publicSubjectId, {
          otp: incorrectOtp,
          source: defaultSource,
          maxAllowedBeforeLockout: { count: 2, window: 4000 },
        });
        expect(res.status).toBe(200);
        const body = v.parse(checkOTPResponseSchema, await res.json());
        expect(body.valid).toBe(false);
        expect(body.lockout).toBeUndefined();
        return body;
      },
    );

    await $test.step("Wait for OTP checks GSI to update", () =>
      dbItemExists(
        queryOTPChecks(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(ninthOtpCheckId) }), item)
            .success,
      ),
    );

    const { id: tenthOtpCheckId } = await $test.step(
      "Correct OTP: successful response",
      async () => {
        const res = await checkOTP(publicSubjectId, {
          otp: newOtp,
          source: defaultSource,
        });
        expect(res.status).toBe(200);
        const body = v.parse(checkOTPResponseSchema, await res.json());
        expect(body.valid).toBe(true);
        return body;
      },
    );

    await $test.step("Wait for OTP checks GSI and OTPs GSI to update", () =>
      Promise.all([
        dbItemExists(
          queryOTPChecks(publicSubjectId),
          (item) =>
            v.safeParse(v.object({ id: v.literal(tenthOtpCheckId) }), item)
              .success,
        ),
        dbItemExists(
          queryOTPs(publicSubjectId),
          (item) =>
            v.safeParse(
              v.object({
                id: v.literal(newOtpId),
                used: v.literal(true),
              }),
              item,
            ).success,
        ),
      ]),
    );

    const { otp: shortLivedOtp, id: shortLivedOtpId } = await $test.step(
      "Generate a short-lived OTP",
      async () =>
        generateOTP(publicSubjectId, {
          source: defaultSource,
          expiresIn: 2000,
        }),
    );

    await $test.step(
      "Wait for short-lived OTP to expire and for OTPs GSI to update",
      () =>
        Promise.all([
          dbItemExists(
            queryOTPs(publicSubjectId),
            (item) =>
              v.safeParse(v.object({ id: v.literal(shortLivedOtpId) }), item)
                .success,
          ),
          sleep(3_000),
        ]),
    );

    await $test.step("Expired OTP: invalid OTP response", async () => {
      const res = await checkOTP(publicSubjectId, {
        otp: shortLivedOtp,
        source: defaultSource,
      });
      expect(res.status).toBe(200);
      const body = v.parse(checkOTPResponseSchema, await res.json());
      expect(body.valid).toBe(false);
      expect(body.lockout).toBeUndefined();
    });
  },
);
