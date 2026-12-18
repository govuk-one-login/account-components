import type { FastifyReply, FastifyRequest } from "fastify";
import assert from "node:assert";
import { paths } from "../../../utils/paths.js";
import { Scope } from "../../../../../commons/utils/commonTypes.js";
import { InternalApiClient } from "../../../../../commons/utils/apiClients/internalApiClient.js";
import { LockoutType, Source } from "../../../../../commons/utils/constants.js";
import {
  NotificationType,
  sendNotification,
} from "../../../../../commons/utils/notifications/index.js";
import { metrics } from "../../../../../commons/utils/metrics/index.js";
import { MetricUnit } from "@aws-lambda-powertools/metrics";

export async function sharedSendOtpHandler(
  request: FastifyRequest,
  reply: FastifyReply,
  preRedirectCallback?: () => Promise<void>,
) {
  assert.ok(request.session.claims);
  assert.ok(reply.journeyStates?.[Scope.accountDelete]);

  const internalApiClient = new InternalApiClient(
    request.session.claims.internal_api_access_token,
    request.awsLambda?.event,
  );

  const response = await internalApiClient.generateOTP({
    publicSubjectId: request.session.claims.public_sub,
    source: Source["account-delete"],
  });

  if (!response.success) {
    if (response.error === LockoutType.TooManyOTPsRequested) {
      const SingleMetric = metrics.singleMetric();
      SingleMetric.addDimensions({
        type: LockoutType.TooManyOTPsRequested,
      });
      SingleMetric.addMetric("Lockout", MetricUnit.Count, 1);

      reply.journeyStates[Scope.accountDelete].send({
        type: "lockedOutSecurityCodeRequestedTooManyTimes",
      });
      reply.redirect(
        paths.journeys["account-delete"]
          .LOCKED_OUT_SECURITY_CODE_REQUESTED_TOO_MANY_TIMES
          .lockedOutSecurityCodeRequestedTooManyTimes.path,
      );
      return reply;
    }

    throw new Error(response.error);
  }

  await sendNotification({
    notificationType: NotificationType.CONFIRM_YOUR_EMAIL,
    emailAddress: request.session.claims.email,
    otp: response.result.otp,
  });

  if (preRedirectCallback) {
    await preRedirectCallback();
  }

  reply.redirect(
    paths.journeys["account-delete"].EMAIL_NOT_VERIFIED.verifyEmailAddress.path,
  );
  return reply;
}
