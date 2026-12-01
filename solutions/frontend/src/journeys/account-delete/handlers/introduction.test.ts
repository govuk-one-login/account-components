import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FastifyRequest, FastifyReply } from "fastify";
import { Scope } from "../../../../../commons/utils/commonTypes.js";

const mockSharedSendOtpHandler = vi.fn();
const mockStartJourneyAction = vi.fn();
const mockGetLockouts = vi.fn();

vi.mock(import("../utils/sharedSendOtpHandler.js"), () => ({
  sharedSendOtpHandler: mockSharedSendOtpHandler,
}));

vi.mock(import("../../utils/journeyActions.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  startJourneyAction: mockStartJourneyAction,
}));

// @ts-expect-error
vi.mock(
  import("../../../../../commons/utils/apiClients/internalApiClient.js"),
  () => ({
    InternalApiClient: vi.fn().mockImplementation(function () {
      return {
        getLockouts: mockGetLockouts,
      };
    }),
  }),
);

const { introductionGetHandler, introductionPostHandler } =
  await import("./introduction.js");

describe("introduction handlers", () => {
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
        },
      },
    };
    mockReply = {
      render: vi.fn().mockResolvedValue(undefined),
      redirect: vi.fn().mockReturnThis(),
      journeyStates: {
        "account-delete": {
          send: vi.fn(),
        },
      } as unknown as FastifyReply["journeyStates"],
    } as unknown as FastifyReply;

    mockGetLockouts.mockResolvedValue({ success: true, result: [] });
  });

  describe("introductionGetHandler", () => {
    it("should render introduction template when no lockouts", async () => {
      const result = await introductionGetHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockStartJourneyAction).toHaveBeenCalledWith(
        { action: "temp-account-delete-action" },
        mockRequest,
        mockReply,
      );
      expect(mockGetLockouts).toHaveBeenCalledWith({
        publicSubjectId: "test-public-sub",
        source: "account-delete",
      });
      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/introduction.njk",
        undefined,
      );
      expect(result).toBe(mockReply);
    });

    it("should throw if reply.render is not available", async () => {
      delete mockReply.render;

      await expect(
        introductionGetHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });

    it("should throw if getLockouts returns an error", async () => {
      mockGetLockouts.mockResolvedValue({
        success: false,
        error: "SomeError",
      });

      await expect(
        introductionGetHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow("SomeError");
    });

    it("should send lockedOutSecurityCodeRequestedTooManyTimes event and redirect when TooManyOTPsRequested lockout", async () => {
      mockGetLockouts.mockResolvedValue({
        success: true,
        result: [{ type: "TooManyOTPsRequested" }],
      });

      const result = await introductionGetHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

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

    it("should send lockedOutSecurityCodeEnteredTooManyTimes event and redirect when TooManyIncorrectOTPsEntered lockout", async () => {
      mockGetLockouts.mockResolvedValue({
        success: true,
        result: [{ type: "TooManyIncorrectOTPsEntered" }],
      });

      const result = await introductionGetHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(
        mockReply.journeyStates?.[Scope.accountDelete]?.send,
      ).toHaveBeenCalledWith({
        type: "lockedOutSecurityCodeEnteredTooManyTimes",
      });
      expect(mockReply.redirect).toHaveBeenCalledWith(
        "/reset-delete/security-code-entered-exceeded",
      );
      expect(result).toBe(mockReply);
    });

    it("should send lockedOutPasswordEnteredTooManyTimes event and redirect when TooManyIncorrectPasswordsEntered lockout", async () => {
      mockGetLockouts.mockResolvedValue({
        success: true,
        result: [{ type: "TooManyIncorrectPasswordsEntered" }],
      });

      const result = await introductionGetHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(
        mockReply.journeyStates?.[Scope.accountDelete]?.send,
      ).toHaveBeenCalledWith({
        type: "lockedOutPasswordEnteredTooManyTimes",
      });
      expect(mockReply.redirect).toHaveBeenCalledWith(
        "/reset-delete/password-entered-exceeded",
      );
      expect(result).toBe(mockReply);
    });

    it("should throw if session claims are not available", async () => {
      delete mockRequest.session;

      await expect(
        introductionGetHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });

    it("should throw if journey states are not available", async () => {
      delete mockReply.journeyStates;

      await expect(
        introductionGetHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });
  });

  describe("introductionPostHandler", () => {
    it("should delegate to sharedSendOtpHandler and return its result", async () => {
      mockSharedSendOtpHandler.mockResolvedValue(mockReply);

      const result = await introductionPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockSharedSendOtpHandler).toHaveBeenCalledWith(
        mockRequest,
        mockReply,
      );
      expect(result).toBe(mockReply);
    });
  });
});
