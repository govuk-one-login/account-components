import type { FastifyReply, FastifyRequest } from "fastify";
import { paths } from "../../../utils/paths.js";
import type { LockoutType } from "../../../../../commons/utils/constants.js";
import { Source } from "../../../../../commons/utils/constants.js";
import assert from "node:assert";
import { Scope } from "../../../../../commons/utils/commonTypes.js";
import { InternalApiClient } from "../../../../../commons/utils/apiClients/internalApiClient.js";

export const handleLockoutGetRoute = async (
  request: FastifyRequest,
  reply: FastifyReply,
  lockoutType: LockoutType,
  handler: () => Promise<{
    getHandler: (req: FastifyRequest, rep: FastifyReply) => unknown;
  }>,
) => {
  assert.ok(request.session.claims);

  const internalApiClient = new InternalApiClient(
    request.session.claims.internal_api_access_token,
    request.awsLambda?.event,
  );

  const response = await internalApiClient.getLockouts({
    publicSubjectId: request.session.claims.public_sub,
    source: Source["account-delete"],
    type: lockoutType,
  });

  if (!response.success) {
    throw new Error(response.error);
  }

  const returnToJourney = !response.result.length;

  if (returnToJourney) {
    assert.ok(reply.journeyStates?.[Scope.accountDelete]);
    reply.journeyStates[Scope.accountDelete].send({
      type: "returnToStateBeforeLockout",
    });
    reply.redirect(
      paths.journeys["account-delete"].EMAIL_NOT_VERIFIED.introduction.path,
    );
    return reply;
  }

  return (await handler()).getHandler(request, reply);
};
