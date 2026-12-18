import { type FastifyReply, type FastifyRequest } from "fastify";
import assert from "node:assert";
import { paths } from "../../../utils/paths.js";
import {
  getFormErrors,
  checkValueForFormErrors,
  getFormErrorsList,
} from "../../../utils/formErrorsHelpers.js";
import * as v from "valibot";
import { Scope } from "../../../../../commons/utils/commonTypes.js";
import { InternalApiClient } from "../../../../../commons/utils/apiClients/internalApiClient.js";
import { LockoutType, Source } from "../../../../../commons/utils/constants.js";
import {
  completeJourneyActionSuccessfully,
  startJourneyAction,
} from "../../utils/journeyActions.js";
import { metrics } from "../../../../../commons/utils/metrics/index.js";
import { MetricUnit } from "@aws-lambda-powertools/metrics";

const render = async (reply: FastifyReply, options?: object) => {
  assert.ok(reply.render);
  await reply.render(
    "journeys/account-delete/templates/enterPassword.njk",
    options,
  );
};

export async function enterPasswordGetHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  await startJourneyAction<"verifyPassword">(
    { action: "verify-password" },
    request,
    reply,
  );

  await render(reply);
  return reply;
}

export async function enterPasswordPostHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  assert.ok(reply.journeyStates?.[Scope.accountDelete]);

  const bodySchema = v.object({
    password: v.pipe(
      v.string(),
      v.minLength(1, request.i18n.t("journey:enterPassword.formErrors.empty")),
    ),
  });
  const bodyValidation = checkValueForFormErrors(request.body, bodySchema);

  if (!bodyValidation.success) {
    await render(reply, {
      errors: bodyValidation.formErrors,
      errorList: getFormErrorsList(bodyValidation.formErrors),
    });
    return reply;
  }

  const body = bodyValidation.parsedValue;

  assert.ok(request.session.claims);
  const internalApiClient = new InternalApiClient(
    request.session.claims.internal_api_access_token,
    request.awsLambda?.event,
  );

  assert.ok(request.session.claims.account_data_api_access_token);

  const response = await internalApiClient.checkPassword({
    publicSubjectId: request.session.claims.public_sub,
    password: body.password,
    source: Source["account-delete"],
    adapiAccessToken: request.session.claims.account_data_api_access_token,
  });

  if (!response.success) {
    if (response.error === LockoutType.TooManyIncorrectPasswordsEntered) {
      const SingleMetric = metrics.singleMetric();
      SingleMetric.addDimensions({
        type: LockoutType.TooManyIncorrectPasswordsEntered,
      });
      SingleMetric.addMetric("Lockout", MetricUnit.Count, 1);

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

    throw new Error(response.error);
  }

  if (!response.result.valid) {
    const formErrors = getFormErrors([
      {
        msg: request.i18n.t("journey:enterPassword.formErrors.incorrect"),
        fieldId: "password",
      },
    ]);

    await render(reply, {
      errors: formErrors,
      errorList: getFormErrorsList(formErrors),
    });
    return reply;
  }

  await completeJourneyActionSuccessfully<"verifyPassword">(
    {
      action: "verify-password",
      details: {},
    },
    request,
    reply,
  );

  reply.journeyStates[Scope.accountDelete].send({
    type: "authenticated",
  });

  reply.redirect(paths.journeys["account-delete"].AUTHENTICATED.confirm.path);
  return reply;
}
