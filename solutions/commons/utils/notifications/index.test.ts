import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { sendNotification, NotificationType } from "./index.js";

const mockSendMessage = vi.fn();

// @ts-expect-error
vi.mock(import("../awsClient/sqsClient/index.js"), () => ({
  getSqsClient: vi.fn(() => ({
    sendMessage: mockSendMessage,
  })),
}));

describe("sendNotification", () => {
  const originalEnv = process.env["NOTIFICATIONS_QUEUE_URL"];

  beforeEach(() => {
    process.env["NOTIFICATIONS_QUEUE_URL"] =
      "https://sqs.eu-west-2.amazonaws.com/123456789012/test-queue";
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env["NOTIFICATIONS_QUEUE_URL"] = originalEnv;
  });

  it("should send message to SQS queue", async () => {
    const message = {
      emailAddress: "test@example.com",
      notificationType: NotificationType.CREATE_PASSKEY_WITHOUT_DISPLAY_NAME,
    } as const;

    await sendNotification(message);

    expect(mockSendMessage).toHaveBeenCalledWith({
      QueueUrl: "https://sqs.eu-west-2.amazonaws.com/123456789012/test-queue",
      MessageBody: JSON.stringify(message),
    });
  });

  it("should send OTP message to SQS queue", async () => {
    const message = {
      emailAddress: "test@example.com",
      notificationType: NotificationType.CONFIRM_YOUR_EMAIL,
      otp: "123456",
    } as const;

    await sendNotification(message);

    expect(mockSendMessage).toHaveBeenCalledWith({
      QueueUrl: "https://sqs.eu-west-2.amazonaws.com/123456789012/test-queue",
      MessageBody: JSON.stringify(message),
    });
  });

  it("should throw error when NOTIFICATIONS_QUEUE_URL is not set", async () => {
    delete process.env["NOTIFICATIONS_QUEUE_URL"];

    const message = {
      emailAddress: "test@example.com",
      notificationType: NotificationType.CREATE_PASSKEY_WITHOUT_DISPLAY_NAME,
    } as const;

    await expect(sendNotification(message)).rejects.toThrow();
  });
});
