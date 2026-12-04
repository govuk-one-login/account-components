import { expect } from "@playwright/test";
import { bdd } from "./fixtures.js";
import { getApiBaseUrl } from "../../utils/getApiBaseUrl.js";
import * as v from "valibot";
import { randomUUID } from "node:crypto";
import assert from "node:assert";
import { dbItemExists } from "../../utils/dbItemExists.js";

const { When } = bdd;

const generateOTPEndpointPath = "/generate-otp";

const Source = {
  "account-delete": "account-delete",
  "passkey-create": "passkey-create",
} as const;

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

const errorResponseSchema = v.object({
  code: v.number(),
});

const generateOTP = async (
  publicSubjectId: string,
  body: Record<string, unknown>,
) => {
  const baseUrl = await getApiBaseUrl();
  return fetch(`${baseUrl}${generateOTPEndpointPath}/${publicSubjectId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
};

const defaultBody = { source: Source["account-delete"] };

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

const queryLockouts = (publicSubjectId: string) => ({
  ...baseQuery(publicSubjectId),
  TableName: "amc-Lockouts",
});

When(
  "I run the generate OTP endpoint scenario",
  async ({ scenarioData, $test }) => {
    const publicSubjectId = scenarioData.id;
    const otherPublicSubjectId = randomUUID();

    await $test.step("Invalid requests", async () => {
      const invalidRequests = [
        generateOTP(publicSubjectId, {}),
        generateOTP(publicSubjectId, { source: "invalid-source" }),
        generateOTP(publicSubjectId, { ...defaultBody, expiresIn: 0 }),
        generateOTP(publicSubjectId, { ...defaultBody, expiresIn: 1.5 }),
        generateOTP(publicSubjectId, { ...defaultBody, lockoutDuration: 0 }),
        generateOTP(publicSubjectId, {
          ...defaultBody,
          lockoutDuration: 1.5,
        }),
        generateOTP(publicSubjectId, {
          ...defaultBody,
          maxAllowedBeforeLockout: { count: 0 },
        }),
        generateOTP(publicSubjectId, {
          ...defaultBody,
          maxAllowedBeforeLockout: { count: 1.5 },
        }),
        generateOTP(publicSubjectId, {
          ...defaultBody,
          maxAllowedBeforeLockout: { window: 0 },
        }),
        generateOTP(publicSubjectId, {
          ...defaultBody,
          maxAllowedBeforeLockout: { window: 1.5 },
        }),
      ];

      for (const invalidRequest of await Promise.all(invalidRequests)) {
        expect(invalidRequest.status).toBe(400);
        const body = v.parse(errorResponseSchema, await invalidRequest.json());
        expect(body.code).toBe(1001);
      }
    });

    const {
      otp: firstOtp,
      expiresAt: firstOtpExpiresAt,
      id: firstOtpId,
    } = await $test.step(
      "Generate OTP: issues a new OTP expiring in ~900s",
      async () => {
        const before = Date.now();
        const res = await generateOTP(publicSubjectId, defaultBody);
        const after = Date.now();
        expect(res.status).toBe(200);
        const body = v.parse(generateOTPResponseSchema, await res.json());
        expect(body.otp).toMatch(/^\d{6}$/);
        expect(body.expiresAt).toBeGreaterThanOrEqual(before + 900000);
        expect(body.expiresAt).toBeLessThanOrEqual(after + 900000);
        return body;
      },
    );

    await $test.step("Wait for OTPs GSI to update", () =>
      dbItemExists(
        queryOTPs(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(firstOtpId) }), item).success,
      ),
    );

    const { id: secondOtpId, otp: secondOtp } = await $test.step(
      "Generate OTP: reuses the same OTP and expiresAt",
      async () => {
        const res = await generateOTP(publicSubjectId, defaultBody);
        expect(res.status).toBe(200);
        const body = v.parse(generateOTPResponseSchema, await res.json());
        expect(body.otp).toBe(firstOtp);
        expect(body.expiresAt).toBe(firstOtpExpiresAt);
        return body;
      },
    );

    await $test.step("Wait for OTPs GSI to update", () =>
      dbItemExists(
        queryOTPs(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(secondOtpId) }), item).success,
      ),
    );

    const {
      otp: thirdOtp,
      id: thirdOtpId,
      lockout: thirdOtpLockout,
    } = await $test.step(
      "Generate OTP reissueUnusedUnexpiredOTP=false, maxAllowedBeforeLockout.count=3: issues a new OTP expiring in ~900s, creates lockout",
      async () => {
        const before = Date.now();
        const res = await generateOTP(publicSubjectId, {
          ...defaultBody,
          reissueUnusedUnexpiredOTP: false,
          lockoutDuration: 5000,
          maxAllowedBeforeLockout: { count: 3 },
        });
        const after = Date.now();
        expect(res.status).toBe(200);
        const body = v.parse(generateOTPResponseSchema, await res.json());
        expect(body.otp).toMatch(/^\d{6}$/);
        expect(body.otp).not.toBe(secondOtp);
        expect(body.expiresAt).toBeGreaterThanOrEqual(before + 900000);
        expect(body.expiresAt).toBeLessThanOrEqual(after + 900000);
        expect(body.lockout?.source).toBe(Source["account-delete"]);
        expect(body.lockout?.type).toBe("TooManyOTPsRequested");
        expect(body.lockout?.lockedOutUntil).toBeGreaterThanOrEqual(
          before + 5000,
        );
        expect(body.lockout?.lockedOutUntil).toBeLessThanOrEqual(after + 5000);
        return body;
      },
    );

    await $test.step("Wait for OTPs GSI and lockouts GSI to update", () =>
      Promise.all([
        dbItemExists(queryOTPs(publicSubjectId), (item) => {
          assert.ok(thirdOtpLockout);
          return v.safeParse(
            v.object({
              id: v.literal(firstOtpId),
              lockouts: v.tuple([
                v.object({
                  id: v.literal(thirdOtpLockout.id),
                }),
              ]),
            }),
            item,
          ).success;
        }),
        dbItemExists(queryOTPs(publicSubjectId), (item) => {
          assert.ok(thirdOtpLockout);
          return v.safeParse(
            v.object({
              id: v.literal(secondOtpId),
              lockouts: v.tuple([
                v.object({
                  id: v.literal(thirdOtpLockout.id),
                }),
              ]),
            }),
            item,
          ).success;
        }),
        dbItemExists(queryOTPs(publicSubjectId), (item) => {
          assert.ok(thirdOtpLockout);
          return v.safeParse(
            v.object({
              id: v.literal(thirdOtpId),
              lockouts: v.tuple([
                v.object({
                  id: v.literal(thirdOtpLockout.id),
                }),
              ]),
            }),
            item,
          ).success;
        }),
        dbItemExists(queryLockouts(publicSubjectId), (item) => {
          assert.ok(thirdOtpLockout);
          return v.safeParse(
            v.object({ id: v.literal(thirdOtpLockout.id) }),
            item,
          ).success;
        }),
      ]),
    );

    await $test.step("Generate OTP: locked out", async () => {
      const res = await generateOTP(publicSubjectId, defaultBody);
      expect(res.status).toBe(403);
      const body = v.parse(errorResponseSchema, await res.json());
      expect(body.code).toBe(1002);
    });

    await $test.step("Wait for lockout to expire", () => sleep(6_000));

    const { otp: fourthOtp, id: fourthOtpId } = await $test.step(
      "Generate OTP, expiresIn=4s: issues a new OTP expiring in ~4s",
      async () => {
        const before = Date.now();
        const res = await generateOTP(publicSubjectId, {
          ...defaultBody,
          expiresIn: 4000,
        });
        const after = Date.now();
        expect(res.status).toBe(200);
        const body = v.parse(generateOTPResponseSchema, await res.json());
        expect(body.otp).toMatch(/^\d{6}$/);
        expect(body.otp).not.toBe(thirdOtp);
        expect(body.expiresAt).toBeGreaterThanOrEqual(before + 4000);
        expect(body.expiresAt).toBeLessThanOrEqual(after + 4000);
        return body;
      },
    );

    await $test.step(
      "Wait for longer than next window, for OTP to expire and for OTPs GSI to update",
      () =>
        Promise.all([
          sleep(5_000),
          dbItemExists(
            queryOTPs(publicSubjectId),
            (item) =>
              v.safeParse(v.object({ id: v.literal(fourthOtpId) }), item)
                .success,
          ),
        ]),
    );

    const {
      otp: fifthOtp,
      expiresAt: fifthOtpExpiresAt,
      id: fifthOtpId,
    } = await $test.step(
      "Generate OTP, maxAllowedBeforeLockout.count=2, maxAllowedBeforeLockout.window=4000: issues a new OTP expiring in ~900s (does not reissue expired OTP), does not consider OTPs outside of window and so does not create lockout",
      async () => {
        const before = Date.now();
        const res = await generateOTP(publicSubjectId, {
          ...defaultBody,
          maxAllowedBeforeLockout: { count: 2, window: 4000 },
        });
        const after = Date.now();
        expect(res.status).toBe(200);
        const body = v.parse(generateOTPResponseSchema, await res.json());
        expect(body.otp).toMatch(/^\d{6}$/);
        expect(body.otp).not.toBe(fourthOtp);
        expect(body.expiresAt).toBeGreaterThanOrEqual(before + 900000);
        expect(body.expiresAt).toBeLessThanOrEqual(after + 900000);
        return body;
      },
    );

    await $test.step("Wait for OTPs GSI to update", () =>
      dbItemExists(
        queryOTPs(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(fifthOtpId) }), item).success,
      ),
    );

    const {
      otp: sixthOtp,
      expiresAt: sixthOtpExpiresAt,
      id: sixthOtpId,
    } = await $test.step(
      "Generate OTP: reuses the same OTP and expiresAt",
      async () => {
        const res = await generateOTP(publicSubjectId, defaultBody);
        expect(res.status).toBe(200);
        const body = v.parse(generateOTPResponseSchema, await res.json());
        expect(body.otp).toBe(fifthOtp);
        expect(body.expiresAt).toBe(fifthOtpExpiresAt);
        return body;
      },
    );

    await $test.step("Wait for OTPs GSI to update", () =>
      dbItemExists(
        queryOTPs(publicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(sixthOtpId) }), item).success,
      ),
    );

    const {
      id: seventhOtpId,
      otp: seventhOtp,
      lockout: seventhOtpLockout,
    } = await $test.step(
      "Generate OTP, maxAllowedBeforeLockout.count=1: reuses the same OTP and expiresAt, creates lockout",
      async () => {
        const before = Date.now();
        const res = await generateOTP(publicSubjectId, {
          ...defaultBody,
          maxAllowedBeforeLockout: { count: 1 },
        });
        const after = Date.now();
        expect(res.status).toBe(200);
        const body = v.parse(generateOTPResponseSchema, await res.json());
        expect(body.otp).toBe(sixthOtp);
        expect(body.expiresAt).toBe(sixthOtpExpiresAt);
        expect(body.lockout?.source).toBe(Source["account-delete"]);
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

    await $test.step("Wait for OTPs GSI and lockouts GSI to update", () =>
      Promise.all([
        dbItemExists(queryOTPs(publicSubjectId), (item) => {
          assert.ok(seventhOtpLockout);
          return v.safeParse(
            v.object({
              id: v.literal(seventhOtpId),
              lockouts: v.tuple([
                v.object({
                  id: v.literal(seventhOtpLockout.id),
                }),
              ]),
            }),
            item,
          ).success;
        }),
        dbItemExists(queryLockouts(publicSubjectId), (item) => {
          assert.ok(seventhOtpLockout);
          return v.safeParse(
            v.object({ id: v.literal(seventhOtpLockout.id) }),
            item,
          ).success;
        }),
      ]),
    );

    await $test.step("Generate OTP: locked out", async () => {
      const res = await generateOTP(publicSubjectId, defaultBody);
      expect(res.status).toBe(403);
      const body = v.parse(errorResponseSchema, await res.json());
      expect(body.code).toBe(1002);
    });

    const { id: eighthOtpId } = await $test.step(
      "Generate OTP for different publicSubjectId: issues a new OTP expiring in ~900s",
      async () => {
        const before = Date.now();
        const res = await generateOTP(otherPublicSubjectId, defaultBody);
        const after = Date.now();
        expect(res.status).toBe(200);
        const body = v.parse(generateOTPResponseSchema, await res.json());
        expect(body.otp).toMatch(/^\d{6}$/);
        expect(body.expiresAt).toBeGreaterThanOrEqual(before + 900000);
        expect(body.expiresAt).toBeLessThanOrEqual(after + 900000);
        return body;
      },
    );

    await $test.step("Wait for OTPs GSI to update", () =>
      dbItemExists(
        queryOTPs(otherPublicSubjectId),
        (item) =>
          v.safeParse(v.object({ id: v.literal(eighthOtpId) }), item).success,
      ),
    );

    await $test.step(
      "Generate OTP for different source: issues a new OTP expiring in ~900s (does not consider lockouts for other sources)",
      async () => {
        const before = Date.now();
        const res = await generateOTP(publicSubjectId, {
          source: Source["passkey-create"],
        });
        const after = Date.now();
        expect(res.status).toBe(200);
        const body = v.parse(generateOTPResponseSchema, await res.json());
        expect(body.otp).toMatch(/^\d{6}$/);
        expect(body.otp).not.toBe(seventhOtp);
        expect(body.expiresAt).toBeGreaterThanOrEqual(before + 900000);
        expect(body.expiresAt).toBeLessThanOrEqual(after + 900000);
      },
    );
  },
);
