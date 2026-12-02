import { decodeJwt } from "jose";
import { paths } from "../utils/paths.js";
import type { FastifyInstance, FastifyRequest } from "fastify";
import * as v from "valibot";
import { LockoutType, Source } from "../../../commons/utils/constants.js";
import { randomUUID } from "node:crypto";

const getToken = (request: FastifyRequest) =>
  request.headers.authorization?.split(" ")[1];

export const internalApi = function (app: FastifyInstance) {
  app.post(paths.internalApi.generateOTP, async function (request, reply) {
    const body = v.safeParse(
      v.object({
        source: v.optional(v.enum(Source)),
        expiresIn: v.optional(v.number()),
      }),
      request.body,
    );

    if (!body.success) {
      reply.status(400);
      reply.send({
        code: 1001,
        message: "InvalidRequest",
      });
      return reply;
    }

    const otp = "192837";
    const expiresAt = Date.now() + (body.output.expiresIn ?? 900000);

    const token = getToken(request);
    if (token) {
      const claims = decodeJwt(token);

      if (claims["generateOTP_scenario"] === "too_many_otps_requested") {
        reply.status(403);
        reply.send({
          code: 1002,
          message: "TooManyOTPsRequested",
        });
        return reply;
      } else if (claims["generateOTP_scenario"] === "successful_with_lockout") {
        reply.send({
          id: randomUUID(),
          otp,
          expiresAt,
          lockout: {
            id: randomUUID(),
            source: body.output.source,
            type: "TooManyOTPsRequested",
            lockedOutAt: Date.now() - 60000 * 15,
            lockedOutUntil: Date.now() + 60000 * 15,
          },
        });
        return reply;
      }
    }

    reply.send({
      id: randomUUID(),
      otp,
      expiresAt,
    });
    return reply;
  });

  app.post(paths.internalApi.checkOTP, async function (request, reply) {
    const body = v.safeParse(
      v.object({
        source: v.optional(v.enum(Source)),
      }),
      request.body,
    );

    if (!body.success) {
      reply.status(400);
      reply.send({
        code: 1001,
        message: "InvalidRequest",
      });
      return reply;
    }

    const token = getToken(request);
    if (token) {
      const claims = decodeJwt(token);

      if (claims["checkOTP_scenario"] === "too_many_incorrect_otps_entered") {
        reply.status(403);
        reply.send({
          code: 1002,
          message: "TooManyIncorrectOTPsEntered",
        });
        return reply;
      } else if (claims["checkOTP_scenario"] === "incorrect_otp") {
        reply.send({
          id: randomUUID(),
          valid: false,
        });
        return reply;
      } else if (claims["checkOTP_scenario"] === "incorrect_otp_with_lockout") {
        reply.send({
          id: randomUUID(),
          valid: false,
          lockout: {
            id: randomUUID(),
            source: body.output.source,
            type: "TooManyIncorrectOTPsEntered",
            lockedOutAt: Date.now() - 60000 * 15,
            lockedOutUntil: Date.now() + 60000 * 15,
          },
        });
        return reply;
      }
    }

    reply.send({
      id: randomUUID(),
      valid: true,
    });
    return reply;
  });

  app.post(paths.internalApi.checkPassword, async function (request, reply) {
    const body = v.safeParse(
      v.object({
        source: v.optional(v.enum(Source)),
      }),
      request.body,
    );

    if (!body.success) {
      reply.status(400);
      reply.send({
        code: 1001,
        message: "InvalidRequest",
      });
      return reply;
    }

    const token = getToken(request);
    if (token) {
      const claims = decodeJwt(token);

      if (
        claims["checkPassword_scenario"] ===
        "too_many_incorrect_passwords_entered"
      ) {
        reply.status(403);
        reply.send({
          code: 1002,
          message: "TooManyIncorrectPasswordsEntered",
        });
        return reply;
      } else if (
        claims["checkPassword_scenario"] === "incorrect_password" // pragma: allowlist secret
      ) {
        reply.send({
          id: randomUUID(),
          valid: false,
        });
        return reply;
      } else if (
        claims["checkPassword_scenario"] === "incorrect_password_with_lockout" // pragma: allowlist secret
      ) {
        reply.send({
          id: randomUUID(),
          valid: false,
          lockout: {
            id: randomUUID(),
            source: body.output.source,
            type: "TooManyIncorrectPasswordsEntered",
            lockedOutAt: Date.now() - 60000 * 15,
            lockedOutUntil: Date.now() + 60000 * 15,
          },
        });
        return reply;
      }
    }

    reply.send({
      id: randomUUID(),
      valid: true,
    });
    return reply;
  });

  app.get(paths.internalApi.lockouts, async function (request, reply) {
    const token = getToken(request);
    if (token) {
      const claims = decodeJwt(token);

      const lockoutScenarios: Record<string, LockoutType> = {
        locked_out_too_many_otps_requested: LockoutType.TooManyOTPsRequested,
        locked_out_too_many_incorrect_otps_entered:
          LockoutType.TooManyIncorrectOTPsEntered,
        locked_out_too_many_incorrect_passwords_entered:
          LockoutType.TooManyIncorrectPasswordsEntered, // pragma: allowlist secret
      };

      if (
        typeof claims["lockouts_scenario"] === "string" &&
        lockoutScenarios[claims["lockouts_scenario"]] !== undefined
      ) {
        const queryParams = v.safeParse(
          v.object({
            source: v.enum(Source),
          }),
          request.query,
        );

        if (!queryParams.success) {
          reply.status(400);
          reply.send({
            code: 1001,
            message: "InvalidRequest",
          });
          return reply;
        }

        reply.send([
          {
            id: randomUUID(),
            source: queryParams.output.source,
            type: lockoutScenarios[claims["lockouts_scenario"]],
            lockedOutAt: Date.now() - 60000 * 15,
            lockedOutUntil: Date.now() + 60000 * 15,
          },
        ]);
        return reply;
      }
    }

    reply.send([]);
    return reply;
  });
};
