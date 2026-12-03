import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FastifyRequest, FastifyReply } from "fastify";
import { Scope } from "../../../../../commons/utils/commonTypes.js";

const mockSharedSendOtpHandler = vi.fn();
const mockStartJourneyAction = vi.fn();
const mockCompleteJourneyActionSuccessfully = vi.fn();
const mockGetLockouts = vi.fn();

vi.mock(import("../utils/sharedSendOtpHandler.js"), () => ({
  sharedSendOtpHandler: mockSharedSendOtpHandler,
}));

vi.mock(import("../../utils/journeyActions.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  startJourneyAction: mockStartJourneyAction,
  completeJourneyActionSuccessfully: mockCompleteJourneyActionSuccessfully,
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
        { action: "landing" },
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

    it.each([
      {
        lockoutType: "TooManyOTPsRequested",
        event: "lockedOutSecurityCodeRequestedTooManyTimes",
        redirect: "/reset-delete/security-code-requested-too-many-times",
      },
      {
        lockoutType: "TooManyIncorrectOTPsEntered",
        event: "lockedOutSecurityCodeEnteredTooManyTimes",
        redirect: "/reset-delete/security-code-entered-exceeded",
      },
      {
        lockoutType: "TooManyIncorrectPasswordsEntered",
        event: "lockedOutPasswordEnteredTooManyTimes",
        redirect: "/reset-delete/password-entered-exceeded",
      },
    ])(
      "should send $event event and redirect when $lockoutType lockout",
      async ({ lockoutType, event, redirect }) => {
        mockGetLockouts.mockResolvedValue({
          success: true,
          result: [{ type: lockoutType }],
        });

        const result = await introductionGetHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        );

        expect(
          mockReply.journeyStates?.[Scope.accountDelete]?.send,
        ).toHaveBeenCalledWith({ type: event });
        expect(mockReply.redirect).toHaveBeenCalledWith(redirect);
        expect(result).toBe(mockReply);
      },
    );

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
    it("should delegate to sharedSendOtpHandler with a callback and return its result", async () => {
      mockSharedSendOtpHandler.mockImplementation(
        (_req: unknown, _reply: unknown, callback: () => Promise<void>) =>
          callback().then(() => mockReply),
      );

      const result = await introductionPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockSharedSendOtpHandler).toHaveBeenCalledWith(
        mockRequest,
        mockReply,
        expect.any(Function),
      );
      expect(mockCompleteJourneyActionSuccessfully).toHaveBeenCalledWith(
        { action: "landing", details: {} },
        mockRequest,
        mockReply,
      );
      expect(result).toBe(mockReply);
    });
  });
});
