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

const render = async (
  request: FastifyRequest,
  reply: FastifyReply,
  options?: object,
) => {
  assert.ok(reply.render);
  assert.ok(request.session.claims?.email);

  await reply.render(
    "journeys/account-delete/templates/verifyEmailAddress.njk",
    {
      resendCodeLinkUrl:
        paths.journeys["account-delete"].EMAIL_NOT_VERIFIED
          .resendEmailVerificationCode.path,
      emailAddress: request.session.claims.email,
      backLink:
        paths.journeys["account-delete"].EMAIL_NOT_VERIFIED.introduction.path,
      ...options,
    },
  );
};

export async function verifyEmailAddressGetHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  await startJourneyAction<"emailOtp">({ action: "email-otp" }, request, reply);

  await render(request, reply);
  return reply;
}

export async function verifyEmailAddressPostHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  assert.ok(reply.journeyStates?.[Scope.accountDelete]);

  const bodySchema = v.object({
    code: v.pipe(
      v.string(),
      v.minLength(
        1,
        request.i18n.t("journey:verifyEmailAddress.formErrors.empty"),
      ),
      v.length(
        6,
        request.i18n.t("journey:verifyEmailAddress.formErrors.invalidFormat"),
      ),
      v.digits(
        request.i18n.t("journey:verifyEmailAddress.formErrors.invalidFormat"),
      ),
    ),
  });
  const bodyValidation = checkValueForFormErrors(request.body, bodySchema);

  if (!bodyValidation.success) {
    await render(request, reply, {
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

  const response = await internalApiClient.checkOTP({
    publicSubjectId: request.session.claims.public_sub,
    otp: body.code,
    source: Source["account-delete"],
  });

  if (!response.success) {
    if (response.error === LockoutType.TooManyIncorrectOTPsEntered) {
      const SingleMetric = metrics.singleMetric();
      SingleMetric.addDimensions({
        type: LockoutType.TooManyIncorrectOTPsEntered,
      });
      SingleMetric.addMetric("Lockout", MetricUnit.Count, 1);

      reply.journeyStates[Scope.accountDelete].send({
        type: "lockedOutSecurityCodeEnteredTooManyTimes",
      });
      reply.redirect(
        paths.journeys["account-delete"]
          .LOCKED_OUT_SECURITY_CODE_ENTERED_TOO_MANY_TIMES
          .lockedOutSecurityCodeEnteredTooManyTimes.path,
      );
      return reply;
    }

    throw new Error(response.error);
  }

  if (!response.result.valid) {
    const formErrors = getFormErrors([
      {
        msg: request.i18n.t("journey:verifyEmailAddress.formErrors.incorrect"),
        fieldId: "code",
      },
    ]);

    await render(request, reply, {
      errors: formErrors,
      errorList: getFormErrorsList(formErrors),
    });
    return reply;
  }

  await completeJourneyActionSuccessfully<"emailOtp">(
    {
      action: "email-otp",
      details: {},
    },
    request,
    reply,
  );

  reply.journeyStates[Scope.accountDelete].send({
    type: "emailVerified",
  });

  reply.redirect(
    paths.journeys["account-delete"].NOT_AUTHENTICATED.enterPassword.path,
  );
  return reply;
}
