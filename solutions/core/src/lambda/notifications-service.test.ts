import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SQSEvent, SQSRecord } from "aws-lambda";
import * as v from "valibot";

const mockGetSecret = vi.fn();
const mockSendEmail = vi.fn();
const mockNotifyClientConstructor = vi.fn();
const mockLogger = {
  info: vi.fn(),
  error: vi.fn(),
  resetKeys: vi.fn(),
  appendKeys: vi.fn(),
};
const mockMetrics = {
  addMetadata: vi.fn(),
  addMetric: vi.fn(),
  publishStoredMetrics: vi.fn(),
  addDimensions: vi.fn(),
};

enum MockNotificationType {
  WITH_NEITHER = "WITH_NEITHER",
  WITH_PERSONALISATION = "WITH_PERSONALISATION",
  WITH_SWITCHES = "WITH_SWITCHES",
  WITH_BOTH = "WITH_BOTH",
}

const mockMessageSchema = v.variant("notificationType", [
  v.pipe(
    v.object({
      notificationType: v.literal(MockNotificationType.WITH_NEITHER),
      emailAddress: v.pipe(v.string(), v.email()),
    }),
    v.transform((input) => ({
      emailAddress: input.emailAddress,
      notificationType: input.notificationType,
      personalisation: {},
      optionalContentSwitches: {},
    })),
  ),
  v.pipe(
    v.object({
      notificationType: v.literal(MockNotificationType.WITH_PERSONALISATION),
      emailAddress: v.pipe(v.string(), v.email()),
      name: v.string(),
    }),
    v.transform((input) => ({
      emailAddress: input.emailAddress,
      notificationType: input.notificationType,
      personalisation: { name: input.name },
      optionalContentSwitches: {},
    })),
  ),
  v.pipe(
    v.object({
      notificationType: v.literal(MockNotificationType.WITH_SWITCHES),
      emailAddress: v.pipe(v.string(), v.email()),
      showHeader: v.boolean(),
      showFooter: v.boolean(),
    }),
    v.transform((input) => ({
      emailAddress: input.emailAddress,
      notificationType: input.notificationType,
      personalisation: {},
      optionalContentSwitches: {
        showHeader: input.showHeader,
        showFooter: input.showFooter,
      },
    })),
  ),
  v.pipe(
    v.object({
      notificationType: v.literal(MockNotificationType.WITH_BOTH),
      emailAddress: v.pipe(v.string(), v.email()),
      name: v.string(),
      showHeader: v.boolean(),
    }),
    v.transform((input) => ({
      emailAddress: input.emailAddress,
      notificationType: input.notificationType,
      personalisation: { name: input.name },
      optionalContentSwitches: { showHeader: input.showHeader },
    })),
  ),
]);

vi.mock(import("@aws-lambda-powertools/parameters/secrets"), () => ({
  getSecret: mockGetSecret,
}));

// @ts-expect-error
vi.mock(import("notifications-node-client"), () => ({
  NotifyClient: class {
    constructor(...args: unknown[]) {
      mockNotifyClientConstructor(...args);
    }
    sendEmail = mockSendEmail;
  },
}));

// @ts-expect-error
vi.mock(import("../../../commons/utils/logger/index.js"), () => ({
  logger: mockLogger,
}));

// @ts-expect-error
vi.mock(import("../../../commons/utils/metrics/index.js"), () => ({
  metrics: mockMetrics,
}));

// @ts-expect-error
vi.mock(import("../../../commons/utils/notifications/index.js"), () => ({
  messageSchema: mockMessageSchema,
  NotificationType: MockNotificationType,
  notifyTemplateIDsSchema: v.pipe(
    v.string(),
    v.parseJson(),
    v.record(v.enum(MockNotificationType), v.string()),
  ),
  sendNotification: vi.fn(),
}));

const createSQSRecord = (
  body: string,
  messageId = "test-message-id",
): SQSRecord => ({
  messageId,
  body,
  receiptHandle: "test-receipt-handle",
  attributes: {
    ApproximateReceiveCount: "1",
    SentTimestamp: "1234567890",
    SenderId: "test-sender",
    ApproximateFirstReceiveTimestamp: "1234567890",
  },
  messageAttributes: {},
  md5OfBody: "test-md5",
  eventSource: "aws:sqs",
  eventSourceARN: "arn:aws:sqs:us-east-1:123456789012:test-queue",
  awsRegion: "us-east-1",
});

const createSQSEvent = (records: SQSRecord[]): SQSEvent => ({
  Records: records,
});

describe("notifications-service", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    mockGetSecret.mockResolvedValue("test-api-key");
    process.env["NOTIFY_API_KEY_SECRET_ARN"] =
      "arn:aws:secretsmanager:us-east-1:123456789012:secret:test";
    process.env["NOTIFY_TEMPLATE_IDS"] = JSON.stringify({
      WITH_NEITHER: "template-neither",
      WITH_PERSONALISATION: "template-personalisation",
      WITH_SWITCHES: "template-switches",
      WITH_BOTH: "template-both",
    });
  });

  it("successfully processes notification with no personalisation or optionalContentSwitches", async () => {
    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockResolvedValue({
      data: { id: "notify-id-000", reference: "ref-000" },
    });

    const message = {
      emailAddress: "test@example.com",
      notificationType: "WITH_NEITHER",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockSendEmail).toHaveBeenCalledWith(
      "template-neither",
      "test@example.com",
      expect.objectContaining({
        personalisation: {},
        reference: expect.any(String),
      }),
    );
    expect(mockMetrics.addMetric).toHaveBeenCalledWith(
      "SendNotificationSucceeded",
      expect.anything(),
      1,
    );
    expect(mockMetrics.addDimensions).toHaveBeenCalledWith({
      notificationType: "WITH_NEITHER",
    });
    expect(mockLogger.appendKeys).toHaveBeenCalledWith({
      notificationType: "WITH_NEITHER",
    });
  });

  it("successfully processes valid notification message with personalisation", async () => {
    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockResolvedValue({
      data: {
        id: "notify-id-123",
        reference: "ref-123",
      },
    });

    const message = {
      emailAddress: "test@example.com",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockSendEmail).toHaveBeenCalledWith(
      "template-personalisation",
      "test@example.com",
      expect.objectContaining({
        personalisation: { name: "Test User" },
        reference: expect.any(String),
      }),
    );
    expect(mockLogger.info).toHaveBeenCalledWith(
      "notification_sent",
      expect.objectContaining({
        messageId: "test-message-id",
        id: "notify-id-123",
      }),
    );
  });

  it("adds to batch failures for invalid message format", async () => {
    const { handler } = await import("./notifications-service.js");

    const event = createSQSEvent([createSQSRecord("invalid-json")]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(1);
    expect(result.batchItemFailures[0]?.itemIdentifier).toBe("test-message-id");
    expect(mockLogger.error).toHaveBeenCalledWith(
      "invalid_message_format",
      expect.objectContaining({ messageId: "test-message-id" }),
    );
    expect(mockMetrics.addMetric).toHaveBeenCalledWith(
      "SendNotificationFailed",
      expect.anything(),
      1,
    );
    expect(mockMetrics.addMetadata).toHaveBeenCalledWith(
      "SendNotificationFailedReason",
      "invalid_message_format",
    );
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("merges optionalContentSwitches into personalisation as yes/no strings", async () => {
    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockResolvedValue({
      data: {
        id: "notify-id-456",
        reference: "ref-456",
      },
    });

    const message = {
      emailAddress: "test@example.com",
      notificationType: "WITH_SWITCHES",
      showHeader: true,
      showFooter: false,
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockSendEmail).toHaveBeenCalledWith(
      "template-switches",
      "test@example.com",
      expect.objectContaining({
        personalisation: {
          showHeader: "yes",
          showFooter: "no",
        },
        reference: expect.any(String),
      }),
    );
  });

  it("merges personalisation and optionalContentSwitches together", async () => {
    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockResolvedValue({
      data: { id: "notify-id-789", reference: "ref-789" },
    });

    const message = {
      emailAddress: "test@example.com",
      notificationType: "WITH_BOTH",
      name: "Test User",
      showHeader: true,
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockSendEmail).toHaveBeenCalledWith(
      "template-both",
      "test@example.com",
      expect.objectContaining({
        personalisation: {
          name: "Test User",
          showHeader: "yes",
        },
        reference: expect.any(String),
      }),
    );
  });

  it("adds to batch failures when template ID not found", async () => {
    vi.resetModules();
    process.env["NOTIFY_TEMPLATE_IDS"] = JSON.stringify({});

    const { handler } = await import("./notifications-service.js");

    const message = {
      emailAddress: "test@example.com",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(1);
    expect(result.batchItemFailures[0]?.itemIdentifier).toBe("test-message-id");
    expect(mockLogger.error).toHaveBeenCalledWith(
      "template_id_not_found",
      expect.objectContaining({ messageId: "test-message-id" }),
    );
    expect(mockMetrics.addMetric).toHaveBeenCalledWith(
      "SendNotificationFailed",
      expect.anything(),
      1,
    );
    expect(mockMetrics.addMetadata).toHaveBeenCalledWith(
      "SendNotificationFailedReason",
      "template_id_not_found",
    );
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("handles axios error when sending notification", async () => {
    const { handler } = await import("./notifications-service.js");

    const axiosError = {
      isAxiosError: true,
      response: {
        status: 400,
        statusText: "Bad Request",
        data: { error: "Invalid template" },
      },
    };
    mockSendEmail.mockRejectedValue(axiosError);

    const message = {
      emailAddress: "test@example.com",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(1);
    expect(result.batchItemFailures[0]?.itemIdentifier).toBe("test-message-id");
    expect(mockLogger.error).toHaveBeenCalledWith(
      "unable_to_send_notification",
      expect.objectContaining({
        messageId: "test-message-id",
        status: 400,
        statusText: "Bad Request",
        details: { error: "Invalid template" },
      }),
    );
    expect(mockMetrics.addMetric).toHaveBeenCalledWith(
      "SendNotificationFailed",
      expect.anything(),
      1,
    );
    expect(mockMetrics.addMetadata).toHaveBeenCalledWith(
      "SendNotificationFailedReason",
      "unable_to_send_notification",
    );
  });

  it("handles non-axios error when sending notification", async () => {
    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockRejectedValue(new Error("Network failure"));

    const message = {
      emailAddress: "test@example.com",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(1);
    expect(result.batchItemFailures[0]?.itemIdentifier).toBe("test-message-id");
    expect(mockLogger.error).toHaveBeenCalledWith(
      "unable_to_send_notification_due_to_an_unknown_error",
      expect.objectContaining({
        messageId: "test-message-id",
        details: "Network failure",
      }),
    );
    expect(mockMetrics.addMetric).toHaveBeenCalledWith(
      "SendNotificationFailed",
      expect.anything(),
      1,
    );
    expect(mockMetrics.addMetadata).toHaveBeenCalledWith(
      "SendNotificationFailedReason",
      "unable_to_send_notification_due_to_an_unknown_error",
    );
  });

  it("processes multiple records sequentially and returns partial failures", async () => {
    const { handler } = await import("./notifications-service.js");

    const callOrder: string[] = [];
    mockSendEmail
      .mockImplementationOnce(async () => {
        callOrder.push("send-1");
        return { data: { id: "notify-1", reference: "ref-1" } };
      })
      .mockImplementationOnce(async () => {
        callOrder.push("send-2");
        throw new Error("Failed");
      });

    const message1 = {
      emailAddress: "test1@example.com",
      notificationType: "WITH_PERSONALISATION",
      name: "User One",
    };
    const message2 = {
      emailAddress: "test2@example.com",
      notificationType: "WITH_SWITCHES",
      showHeader: true,
      showFooter: false,
    };

    const event = createSQSEvent([
      createSQSRecord(JSON.stringify(message1), "msg-1"),
      createSQSRecord(JSON.stringify(message2), "msg-2"),
    ]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(1);
    expect(result.batchItemFailures[0]?.itemIdentifier).toBe("msg-2");

    expect(callOrder).toStrictEqual(["send-1", "send-2"]);

    expect(mockLogger.info).toHaveBeenCalledTimes(1);
    expect(mockLogger.info).toHaveBeenCalledWith(
      "notification_sent",
      expect.objectContaining({
        messageId: "msg-1",
        id: "notify-1",
        reference: "ref-1",
      }),
    );

    expect(mockLogger.resetKeys).toHaveBeenCalledTimes(2);
    expect(mockMetrics.publishStoredMetrics).toHaveBeenCalledTimes(2);
  });

  it("returns empty batch failures for an empty event", async () => {
    const { handler } = await import("./notifications-service.js");

    const event = createSQSEvent([]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockLogger.resetKeys).not.toHaveBeenCalled();
    expect(mockMetrics.publishStoredMetrics).not.toHaveBeenCalled();
  });

  it("sends to stub when email matches NOTIFY_DONT_SEND_EMAILS_TO and NOTIFY_STUB_URL is set", async () => {
    process.env["NOTIFY_DONT_SEND_EMAILS_TO"] = "@test\\.null\\.local$";
    process.env["NOTIFY_STUB_URL"] = "http://stub.local";

    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockResolvedValue({
      data: { id: "notify-id", reference: "ref" },
    });

    const message = {
      emailAddress: "testuser@test.null.local",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockNotifyClientConstructor).toHaveBeenCalledWith(
      "http://stub.local",
      expect.any(String),
    );
    expect(mockSendEmail).toHaveBeenCalledWith(
      "template-personalisation",
      "testuser@test.null.local",
      expect.objectContaining({
        personalisation: { name: "Test User" },
        reference: expect.any(String),
      }),
    );

    delete process.env["NOTIFY_DONT_SEND_EMAILS_TO"];
    delete process.env["NOTIFY_STUB_URL"];
  });

  it("sends notification when email does not match NOTIFY_DONT_SEND_EMAILS_TO", async () => {
    process.env["NOTIFY_DONT_SEND_EMAILS_TO"] = "@test\\.null\\.local$";
    process.env["NOTIFY_STUB_URL"] = "http://stub.local";

    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockResolvedValue({
      data: { id: "notify-id", reference: "ref" },
    });

    const message = {
      emailAddress: "other@example.com",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockNotifyClientConstructor).toHaveBeenCalledWith("test-api-key");
    expect(mockSendEmail).toHaveBeenCalledWith(
      "template-personalisation",
      "other@example.com",
      expect.objectContaining({
        personalisation: { name: "Test User" },
        reference: expect.any(String),
      }),
    );

    delete process.env["NOTIFY_DONT_SEND_EMAILS_TO"];
    delete process.env["NOTIFY_STUB_URL"];
  });

  it("logs notification_would_have_been_sent and skips sending when email matches NOTIFY_DONT_SEND_EMAILS_TO but NOTIFY_STUB_URL is not set", async () => {
    process.env["NOTIFY_DONT_SEND_EMAILS_TO"] = "@test\\.null\\.local$";
    delete process.env["NOTIFY_STUB_URL"];

    const { handler } = await import("./notifications-service.js");

    const message = {
      emailAddress: "testuser@test.null.local",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockLogger.info).toHaveBeenCalledWith(
      "notification_would_have_been_sent",
      expect.objectContaining({
        reference: expect.any(String),
        templateId: "template-personalisation",
        template: "WITH_PERSONALISATION",
      }),
    );

    delete process.env["NOTIFY_DONT_SEND_EMAILS_TO"];
  });

  it("logs notification_would_have_been_sent and skips sending when email matches NOTIFY_DONT_SEND_EMAILS_TO but NOTIFY_STUB_URL is empty", async () => {
    process.env["NOTIFY_DONT_SEND_EMAILS_TO"] = "@test\\.null\\.local$";
    process.env["NOTIFY_STUB_URL"] = "";

    const { handler } = await import("./notifications-service.js");

    const message = {
      emailAddress: "testuser@test.null.local",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockLogger.info).toHaveBeenCalledWith(
      "notification_would_have_been_sent",
      expect.objectContaining({
        reference: expect.any(String),
        templateId: "template-personalisation",
        template: "WITH_PERSONALISATION",
      }),
    );

    delete process.env["NOTIFY_DONT_SEND_EMAILS_TO"];
    delete process.env["NOTIFY_STUB_URL"];
  });

  it("sends notification when NOTIFY_DONT_SEND_EMAILS_TO is not set", async () => {
    delete process.env["NOTIFY_DONT_SEND_EMAILS_TO"];
    delete process.env["NOTIFY_STUB_URL"];

    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockResolvedValue({
      data: { id: "notify-id", reference: "ref" },
    });

    const message = {
      emailAddress: "testuser@test.null.local",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockNotifyClientConstructor).toHaveBeenCalledWith("test-api-key");
    expect(mockSendEmail).toHaveBeenCalledWith(
      "template-personalisation",
      "testuser@test.null.local",
      expect.objectContaining({
        personalisation: { name: "Test User" },
        reference: expect.any(String),
      }),
    );
  });

  it("matches email case-insensitively against NOTIFY_DONT_SEND_EMAILS_TO and sends to stub", async () => {
    process.env["NOTIFY_DONT_SEND_EMAILS_TO"] = "@test\\.null\\.local$";
    process.env["NOTIFY_STUB_URL"] = "http://stub.local";

    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockResolvedValue({
      data: { id: "notify-id", reference: "ref" },
    });

    const message = {
      emailAddress: "TestUser@Test.Null.Local",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    const result = await handler(event);

    expect(result.batchItemFailures).toHaveLength(0);
    expect(mockNotifyClientConstructor).toHaveBeenCalledWith(
      "http://stub.local",
      expect.any(String),
    );
    expect(mockSendEmail).toHaveBeenCalledWith(
      "template-personalisation",
      "TestUser@Test.Null.Local",
      expect.objectContaining({
        personalisation: { name: "Test User" },
        reference: expect.any(String),
      }),
    );

    delete process.env["NOTIFY_DONT_SEND_EMAILS_TO"];
    delete process.env["NOTIFY_STUB_URL"];
  });

  it("calls metrics and logger cleanup methods after each record", async () => {
    const { handler } = await import("./notifications-service.js");

    mockSendEmail.mockResolvedValue({
      data: { id: "notify-id", reference: "ref" },
    });

    const message = {
      emailAddress: "test@example.com",
      notificationType: "WITH_PERSONALISATION",
      name: "Test User",
    };

    const event = createSQSEvent([createSQSRecord(JSON.stringify(message))]);
    await handler(event);

    expect(mockLogger.resetKeys).toHaveBeenCalledTimes(1);
    expect(mockMetrics.publishStoredMetrics).toHaveBeenCalledTimes(1);
  });

  it("throws error when NOTIFY_API_KEY_SECRET_ARN is undefined", async () => {
    delete process.env["NOTIFY_API_KEY_SECRET_ARN"];

    await expect(async () => {
      await import("./notifications-service.js");
    }).rejects.toThrow(
      JSON.stringify({
        msg: "env_var_NOTIFY_API_KEY_SECRET_ARN_is_undefined",
      }),
    );
  });

  it("throws error when getSecret fails", async () => {
    mockGetSecret.mockRejectedValue(new Error("Secret fetch failed"));

    await expect(async () => {
      await import("./notifications-service.js");
    }).rejects.toThrow("error_getting_notify_api_key_secret");
  });

  it("throws error when notify API key is undefined", async () => {
    mockGetSecret.mockResolvedValue(undefined);

    await expect(async () => {
      await import("./notifications-service.js");
    }).rejects.toThrow(
      JSON.stringify({
        msg: "notify_api_key_is_undefined",
        notifyApiKeySecretArn:
          "arn:aws:secretsmanager:us-east-1:123456789012:secret:test",
      }),
    );
  });

  it("throws error when notify API key is not a string", async () => {
    mockGetSecret.mockResolvedValue(12345);

    await expect(async () => {
      await import("./notifications-service.js");
    }).rejects.toThrow(
      JSON.stringify({
        msg: "notify_api_key_is_not_a_string",
        notifyApiKeySecretArn:
          "arn:aws:secretsmanager:us-east-1:123456789012:secret:test",
      }),
    );
  });

  it("throws error when NOTIFY_TEMPLATE_IDS is invalid", async () => {
    process.env["NOTIFY_TEMPLATE_IDS"] = "invalid-json";

    await expect(async () => {
      await import("./notifications-service.js");
    }).rejects.toThrow("invalid_template_ids_format");
  });
});
