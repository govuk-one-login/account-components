import * as v from "valibot";
import { LockoutType, Source } from "./constants.js";

export const databaseItemWithLockouts = v.object({
  id: v.string(),
  publicSubjectId: v.string(),
  source: v.enum(Source),
  createdAt: v.number(),
  lockouts: v.optional(
    v.array(
      v.object({
        type: v.enum(LockoutType),
        id: v.string(),
      }),
    ),
  ),
});

export const otpsDatabaseItem = v.looseObject({
  expiresAt: v.number(),
  otp: v.string(),
  used: v.boolean(),
  keepUntil: v.number(),
  ...databaseItemWithLockouts.entries,
});

export const otpChecksDatabaseItem = v.looseObject({
  successful: v.boolean(),
  keepUntil: v.number(),
  ...databaseItemWithLockouts.entries,
});

export const passwordChecksDatabaseItem = v.looseObject({
  successful: v.boolean(),
  keepUntil: v.number(),
  ...databaseItemWithLockouts.entries,
});

export const lockoutsDatabaseItem = v.looseObject({
  id: v.string(),
  publicSubjectId: v.string(),
  lockedOutAt: v.number(),
  lockedOutUntil: v.number(),
  source: v.enum(Source),
  type: v.enum(LockoutType),
  keepUntil: v.number(),
});
