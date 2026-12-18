import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FastifyRequest, FastifyReply } from "fastify";
import { Scope } from "../../../../../commons/utils/commonTypes.js";

const mockGenerateOTP = vi.fn();
const mockSendNotification = vi.fn();

const mockAddDimensions = vi.fn();
const mockAddMetric = vi.fn();
const mockSingleMetric = vi.fn().mockReturnValue({
  addDimensions: mockAddDimensions,
  addMetric: mockAddMetric,
});

// @ts-expect-error
vi.mock(import("../../../../../commons/utils/metrics/index.js"), () => ({
  metrics: { singleMetric: mockSingleMetric },
}));

// @ts-expect-error
vi.mock(
  import("../../../../../commons/utils/apiClients/internalApiClient.js"),
  () => ({
    InternalApiClient: vi.fn().mockImplementation(function () {
      return {
        generateOTP: mockGenerateOTP,
      };
    }),
  }),
);

// @ts-expect-error
vi.mock(import("../../../../../commons/utils/notifications/index.js"), () => ({
  NotificationType: { CONFIRM_YOUR_EMAIL: "CONFIRM_YOUR_EMAIL" },
  sendNotification: mockSendNotification,
}));

const { sharedSendOtpHandler } = await import("./sharedSendOtpHandler.js");

describe("sharedSendOtpHandler", () => {
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockRequest = {
      session: {
        // @ts-expect-error
        claims: {
          internal_api_access_token: "test-token",
          public_sub: "test-public-sub",
          email: "test@example.com",
        },
      },
    };
    mockReply = {
      redirect: vi.fn().mockReturnThis(),
      journeyStates: {
        "account-delete": {
          send: vi.fn(),
        },
      } as unknown as FastifyReply["journeyStates"],
    } as unknown as FastifyReply;
  });

  it("should generate OTP, send notification and redirect to verify email address page on success", async () => {
    mockGenerateOTP.mockResolvedValue({
      success: true,
      result: { otp: "123456" },
    });

    const result = await sharedSendOtpHandler(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
    );

    expect(mockGenerateOTP).toHaveBeenCalledWith({
      publicSubjectId: "test-public-sub",
      source: "account-delete",
    });
    expect(mockSendNotification).toHaveBeenCalledWith({
      notificationType: "CONFIRM_YOUR_EMAIL",
      emailAddress: "test@example.com",
      otp: "123456",
    });
    expect(mockReply.redirect).toHaveBeenCalledWith(
      "/reset-delete/check-email",
    );
    expect(result).toBe(mockReply);
  });

  it("should call preRedirectCallback before redirecting when provided", async () => {
    mockGenerateOTP.mockResolvedValue({
      success: true,
      result: { otp: "123456" },
    });
    const callOrder: string[] = [];
    const preRedirectCallback = vi.fn().mockImplementation(async () => {
      callOrder.push("callback");
    });
    vi.mocked(mockReply.redirect!).mockImplementation(() => {
      callOrder.push("redirect");
      return mockReply as FastifyReply;
    });

    await sharedSendOtpHandler(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      preRedirectCallback,
    );

    expect(preRedirectCallback).toHaveBeenCalledExactlyOnceWith();
    expect(callOrder).toStrictEqual(["callback", "redirect"]);
  });

  it("should send lockedOutSecurityCodeRequestedTooManyTimes event and redirect when TooManyOTPsRequested", async () => {
    mockGenerateOTP.mockResolvedValue({
      success: false,
      error: "TooManyOTPsRequested",
    });

    const result = await sharedSendOtpHandler(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
    );

    expect(mockAddDimensions).toHaveBeenCalledWith({
      type: "TooManyOTPsRequested",
    });
    expect(mockAddMetric).toHaveBeenCalledWith("Lockout", expect.anything(), 1);
    expect(
      mockReply.journeyStates?.[Scope.accountDelete]?.send,
    ).toHaveBeenCalledWith({
      type: "lockedOutSecurityCodeRequestedTooManyTimes",
    });
    expect(mockReply.redirect).toHaveBeenCalledWith(
      "/reset-delete/security-code-requested-too-many-times",
    );
    expect(result).toBe(mockReply);
  });

  it("should throw when generateOTP returns an unhandled error", async () => {
    mockGenerateOTP.mockResolvedValue({
      success: false,
      error: "UnexpectedError",
    });

    await expect(
      sharedSendOtpHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      ),
    ).rejects.toThrow("UnexpectedError");
  });

  it("should throw if session claims are not available", async () => {
    delete mockRequest.session;

    await expect(
      sharedSendOtpHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      ),
    ).rejects.toThrow();
  });

  it("should throw if account-delete journey state is not available", async () => {
    mockReply.journeyStates = {};

    await expect(
      sharedSendOtpHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      ),
    ).rejects.toThrow();
  });

  it("should throw if journey states are not available", async () => {
    delete mockReply.journeyStates;

    await expect(
      sharedSendOtpHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      ),
    ).rejects.toThrow();
  });
});
