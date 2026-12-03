import { type FastifyReply, type FastifyRequest } from "fastify";
import assert from "node:assert";
import { AccountManagementApiClient } from "../../../../../commons/utils/apiClients/accountManagementApiClient.js";
import { completeJourney } from "../../utils/completeJourney.js";
import {
  completeAllJourneyActionsUnsuccessfully,
  completeJourneyActionSuccessfully,
  unsuccessfulJourneyActionErrors,
  startJourneyAction,
} from "../../utils/journeyActions.js";
import { AccountInterventionsServiceApiClient } from "../../../../../commons/utils/apiClients/accountInterventionsServiceApiClient.js";
import { ExpectedError } from "../../../../../commons/utils/ExpectedError/index.js";

const render = async (reply: FastifyReply, options?: object) => {
  assert.ok(reply.render);
  await reply.render("journeys/account-delete/templates/confirm.njk", options);
};

export async function confirmGetHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  await startJourneyAction<"confirmDelete">(
    { action: "confirm-delete" },
    request,
    reply,
  );

  await render(reply);
  return reply;
}

export async function confirmPostHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  assert.ok(request.session.claims);
  assert.ok(request.session.claims.account_data_api_access_token);

  const accountInterventionsServiceApiClient =
    new AccountInterventionsServiceApiClient(
      request.session.claims.account_interventions_service_api_access_token,
      request.awsLambda?.event,
    );

  const userAisStatus =
    await accountInterventionsServiceApiClient.getUserAisStatus(
      request.session.claims.sub,
      request.session.claims.email,
      request.session.claims.client_id,
    );

  if (!userAisStatus.success) {
    throw new Error(userAisStatus.error);
  }

  if (
    userAisStatus.result.state.suspended &&
    userAisStatus.result.state.resetPassword
  ) {
    throw new ExpectedError(
      "Reset password intervention active",
      "EXPECTED_ERROR_SSAD_RESET_PASSWORD_INTERVENTION",
    );
  }

  if (
    userAisStatus.result.state.blocked ||
    userAisStatus.result.state.suspended
  ) {
    await completeAllJourneyActionsUnsuccessfully(
      {
        ...unsuccessfulJourneyActionErrors.accountHasInterventions,
        extras: {
          accountInterventionsStatus: userAisStatus.result,
        },
      },
      request,
      reply,
    );

    return await completeJourney(request, reply, false);
  }

  const accountManagementApiClient = new AccountManagementApiClient(
    request.session.claims.account_management_api_access_token,
    request.awsLambda?.event,
  );

  assert.ok(request.session.claims.rp_client_id);

  const result = await accountManagementApiClient.deleteAccount(
    request.session.claims.account_data_api_access_token,
    request.session.claims.public_sub,
    "USER_INITIATED_SELF_SERVE",
    request.session.claims.rp_client_id,
  );

  if (!result.success) {
    throw new Error(result.error);
  }

  await completeJourneyActionSuccessfully<"confirmDelete">(
    {
      action: "confirm-delete",
      details: {},
    },
    request,
    reply,
  );

  return await completeJourney(request, reply, true);
}
