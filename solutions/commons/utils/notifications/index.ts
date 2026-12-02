import * as v from "valibot";
import { getSqsClient } from "../awsClient/sqsClient/index.js";
import assert from "node:assert";

export enum NotificationType {
  CREATE_PASSKEY_WITH_DISPLAY_NAME = "CREATE_PASSKEY_WITH_DISPLAY_NAME",
  CREATE_PASSKEY_WITHOUT_DISPLAY_NAME = "CREATE_PASSKEY_WITHOUT_DISPLAY_NAME",
  CONFIRM_YOUR_EMAIL = "CONFIRM_YOUR_EMAIL",
}

export const notifyTemplateIDsSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.record(v.enum(NotificationType), v.string()),
);

export const messageSchema = v.variant("notificationType", [
  v.pipe(
    v.object({
      notificationType: v.literal(
        NotificationType.CREATE_PASSKEY_WITH_DISPLAY_NAME,
      ),
      emailAddress: v.pipe(v.string(), v.email()),
      passkeyName: v.string(),
    }),
    v.transform((input) => {
      return {
        emailAddress: input.emailAddress,
        notificationType: input.notificationType,
        personalisation: {
          passkey_name: input.passkeyName,
        },
        optionalContentSwitches: {},
      };
    }),
  ),
  v.pipe(
    v.object({
      notificationType: v.literal(
        NotificationType.CREATE_PASSKEY_WITHOUT_DISPLAY_NAME,
      ),
      emailAddress: v.pipe(v.string(), v.email()),
    }),
    v.transform((input) => {
      return {
        emailAddress: input.emailAddress,
        notificationType: input.notificationType,
        personalisation: {},
        optionalContentSwitches: {},
      };
    }),
  ),
  v.pipe(
    v.object({
      notificationType: v.literal(NotificationType.CONFIRM_YOUR_EMAIL),
      emailAddress: v.pipe(v.string(), v.email()),
      otp: v.string(),
    }),
    v.transform((input) => {
      return {
        emailAddress: input.emailAddress,
        notificationType: input.notificationType,
        personalisation: {
          otp: input.otp,
        },
        optionalContentSwitches: {},
      };
    }),
  ),
]);

export const sendNotification = async (
  message: v.InferInput<typeof messageSchema>,
) => {
  assert.ok(process.env["NOTIFICATIONS_QUEUE_URL"]);

  const sqsClient = getSqsClient();
  await sqsClient.sendMessage({
    QueueUrl: process.env["NOTIFICATIONS_QUEUE_URL"],
    MessageBody: JSON.stringify(message),
  });
};
