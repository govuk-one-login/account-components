import { type FastifyReply, type FastifyRequest } from "fastify";
import assert from "node:assert";
import {
  completeJourneyActionSuccessfully,
  startJourneyAction,
} from "../../utils/journeyActions.js";
import { sharedSendOtpHandler } from "../utils/sharedSendOtpHandler.js";
import { InternalApiClient } from "../../../../../commons/utils/apiClients/internalApiClient.js";
import { LockoutType, Source } from "../../../../../commons/utils/constants.js";
import { Scope } from "../../../../../commons/utils/commonTypes.js";
import { paths } from "../../../utils/paths.js";

const render = async (reply: FastifyReply, options?: object) => {
  assert.ok(reply.render);
  await reply.render(
    "journeys/account-delete/templates/introduction.njk",
    options,
  );
};

export async function introductionGetHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  await startJourneyAction<"landing">({ action: "landing" }, request, reply);

  assert.ok(request.session.claims);
  assert.ok(reply.journeyStates?.[Scope.accountDelete]);

  const internalApiClient = new InternalApiClient(
    request.session.claims.internal_api_access_token,
    request.awsLambda?.event,
  );

  const response = await internalApiClient.getLockouts({
    publicSubjectId: request.session.claims.public_sub,
    source: Source["account-delete"],
  });

  if (!response.success) {
    throw new Error(response.error);
  }

  if (
    response.result.some(
      (lockout) => lockout.type === LockoutType.TooManyOTPsRequested,
    )
  ) {
    reply.journeyStates[Scope.accountDelete].send({
      type: "lockedOutSecurityCodeRequestedTooManyTimes",
    });
    reply.redirect(
      paths.journeys["account-delete"]
        .LOCKED_OUT_SECURITY_CODE_REQUESTED_TOO_MANY_TIMES
        .lockedOutSecurityCodeRequestedTooManyTimes.path,
    );
    return reply;
  } else if (
    response.result.some(
      (lockout) => lockout.type === LockoutType.TooManyIncorrectOTPsEntered,
    )
  ) {
    reply.journeyStates[Scope.accountDelete].send({
      type: "lockedOutSecurityCodeEnteredTooManyTimes",
    });
    reply.redirect(
      paths.journeys["account-delete"]
        .LOCKED_OUT_SECURITY_CODE_ENTERED_TOO_MANY_TIMES
        .lockedOutSecurityCodeEnteredTooManyTimes.path,
    );
    return reply;
  } else if (
    response.result.some(
      (lockout) =>
        lockout.type === LockoutType.TooManyIncorrectPasswordsEntered,
    )
  ) {
    reply.journeyStates[Scope.accountDelete].send({
      type: "lockedOutPasswordEnteredTooManyTimes",
    });
    reply.redirect(
      paths.journeys["account-delete"]
        .LOCKED_OUT_PASSWORD_ENTERED_TOO_MANY_TIMES
        .lockedOutPasswordEnteredTooManyTimes.path,
    );
    return reply;
  }

  await render(reply);
  return reply;
}

export async function introductionPostHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  return await sharedSendOtpHandler(request, reply, async () => {
    await completeJourneyActionSuccessfully<"landing">(
      {
        action: "landing",
        details: {},
      },
      request,
      reply,
    );
  });
}
