import type { FastifyInstance } from "fastify";
import { paths } from "../../utils/paths.js";
import { LockoutType } from "../../../../commons/utils/constants.js";

export const accountDelete = function (fastify: FastifyInstance) {
  fastify.get(
    paths.journeys["account-delete"].EMAIL_NOT_VERIFIED.introduction.path,
    async function (request, reply) {
      return (
        await import("./handlers/introduction.js")
      ).introductionGetHandler(request, reply);
    },
  );

  fastify.post(
    paths.journeys["account-delete"].EMAIL_NOT_VERIFIED.introduction.path,
    async function (request, reply) {
      return (
        await import("./handlers/introduction.js")
      ).introductionPostHandler(request, reply);
    },
  );

  fastify.get(
    paths.journeys["account-delete"].EMAIL_NOT_VERIFIED
      .resendEmailVerificationCode.path,
    async function (request, reply) {
      return (
        await import("./handlers/resendEmailVerificationCode.js")
      ).resendEmailVerificationCodeGetHandler(request, reply);
    },
  );

  fastify.post(
    paths.journeys["account-delete"].EMAIL_NOT_VERIFIED
      .resendEmailVerificationCode.path,
    async function (request, reply) {
      return (
        await import("./handlers/resendEmailVerificationCode.js")
      ).resendEmailVerificationCodePostHandler(request, reply);
    },
  );

  fastify.get(
    paths.journeys["account-delete"].EMAIL_NOT_VERIFIED.verifyEmailAddress.path,
    async function (request, reply) {
      return (
        await import("./handlers/verifyEmailAddress.js")
      ).verifyEmailAddressGetHandler(request, reply);
    },
  );

  fastify.post(
    paths.journeys["account-delete"].EMAIL_NOT_VERIFIED.verifyEmailAddress.path,
    async function (request, reply) {
      return (
        await import("./handlers/verifyEmailAddress.js")
      ).verifyEmailAddressPostHandler(request, reply);
    },
  );

  fastify.get(
    paths.journeys["account-delete"].NOT_AUTHENTICATED.enterPassword.path,
    async function (request, reply) {
      return (
        await import("./handlers/enterPassword.js")
      ).enterPasswordGetHandler(request, reply);
    },
  );

  fastify.post(
    paths.journeys["account-delete"].NOT_AUTHENTICATED.enterPassword.path,
    async function (request, reply) {
      return (
        await import("./handlers/enterPassword.js")
      ).enterPasswordPostHandler(request, reply);
    },
  );

  fastify.get(
    paths.journeys["account-delete"].AUTHENTICATED.confirm.path,
    async function (request, reply) {
      return (await import("./handlers/confirm.js")).confirmGetHandler(
        request,
        reply,
      );
    },
  );

  fastify.post(
    paths.journeys["account-delete"].AUTHENTICATED.confirm.path,
    async function (request, reply) {
      return (await import("./handlers/confirm.js")).confirmPostHandler(
        request,
        reply,
      );
    },
  );

  fastify.get(
    paths.journeys["account-delete"]
      .LOCKED_OUT_SECURITY_CODE_REQUESTED_TOO_MANY_TIMES
      .lockedOutSecurityCodeRequestedTooManyTimes.path,
    async (request, reply) =>
      (await import("./utils/handleLockoutGetRoute.js")).handleLockoutGetRoute(
        request,
        reply,
        LockoutType.TooManyOTPsRequested,
        () =>
          import("../../handlers/lockouts/lockedOutSecurityCodeRequestedTooManyTimes.js"),
      ),
  );

  fastify.get(
    paths.journeys["account-delete"]
      .LOCKED_OUT_SECURITY_CODE_ENTERED_TOO_MANY_TIMES
      .lockedOutSecurityCodeEnteredTooManyTimes.path,
    async (request, reply) =>
      (await import("./utils/handleLockoutGetRoute.js")).handleLockoutGetRoute(
        request,
        reply,
        LockoutType.TooManyIncorrectOTPsEntered,
        () =>
          import("../../handlers/lockouts/lockedOutSecurityCodeEnteredTooManyTimes.js"),
      ),
  );

  fastify.get(
    paths.journeys["account-delete"].LOCKED_OUT_PASSWORD_ENTERED_TOO_MANY_TIMES
      .lockedOutPasswordEnteredTooManyTimes.path,
    async (request, reply) =>
      (await import("./utils/handleLockoutGetRoute.js")).handleLockoutGetRoute(
        request,
        reply,
        LockoutType.TooManyIncorrectPasswordsEntered,
        () =>
          import("../../handlers/lockouts/lockedOutPasswordEnteredTooManyTimes.js"),
      ),
  );
};
