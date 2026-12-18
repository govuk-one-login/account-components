import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FastifyRequest, FastifyReply } from "fastify";
import { Scope } from "../../../../../commons/utils/commonTypes.js";

const mockCheckOTP = vi.fn();
const mockCompleteJourneyActionSuccessfully = vi.fn();
const mockStartJourneyAction = vi.fn();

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

vi.mock(import("../../utils/journeyActions.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  completeJourneyActionSuccessfully: mockCompleteJourneyActionSuccessfully,
  startJourneyAction: mockStartJourneyAction,
}));

// @ts-expect-error
vi.mock(
  import("../../../../../commons/utils/apiClients/internalApiClient.js"),
  () => ({
    InternalApiClient: vi.fn().mockImplementation(function () {
      return {
        checkOTP: mockCheckOTP,
      };
    }),
  }),
);

const { verifyEmailAddressGetHandler, verifyEmailAddressPostHandler } =
  await import("./verifyEmailAddress.js");

describe("verifyEmailAddress handlers", () => {
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockRequest = {
      session: {
        // @ts-expect-error
        claims: {
          internal_api_access_token: "test-token",
          email: "test@example.com",
          public_sub: "test-public_sub-123",
          redirect_uri: "https://example.com/callback",
          state: "test-state",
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
  });

  describe("verifyEmailAddressGetHandler", () => {
    it("should render verify email address template with resend code link and email address", async () => {
      const result = await verifyEmailAddressGetHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockStartJourneyAction).toHaveBeenCalledWith(
        { action: "email-otp" },
        mockRequest,
        mockReply,
      );
      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/verifyEmailAddress.njk",
        {
          resendCodeLinkUrl: "/reset-delete/resend-email-code",
          emailAddress: "test@example.com",
          backLink: "/reset-delete/start",
        },
      );
      expect(result).toBe(mockReply);
    });

    it("should throw if reply.render is not available", async () => {
      delete mockReply.render;

      await expect(
        verifyEmailAddressGetHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });

    it("should throw if session claims email is not available", async () => {
      // @ts-expect-error
      mockRequest.session = { claims: {} };

      await expect(
        verifyEmailAddressGetHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });
  });

  describe("verifyEmailAddressPostHandler", () => {
    it("should verify OTP challenge, send emailVerified event and redirect when valid code provided", async () => {
      mockRequest.body = { code: "123456" };
      mockRequest.i18n = { t: vi.fn().mockReturnValue("Mock error") } as any;
      mockCheckOTP.mockResolvedValue({
        success: true,
        result: { valid: true },
      });

      const result = await verifyEmailAddressPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockCheckOTP).toHaveBeenCalledWith({
        publicSubjectId: "test-public_sub-123",
        otp: "123456",
        source: "account-delete",
      });
      expect(
        mockReply.journeyStates?.[Scope.accountDelete]?.send,
      ).toHaveBeenCalledWith({
        type: "emailVerified",
      });
      expect(mockCompleteJourneyActionSuccessfully).toHaveBeenCalledWith(
        { action: "email-otp", details: {} },
        mockRequest,
        mockReply,
      );
      expect(mockReply.redirect).toHaveBeenCalledWith(
        "/reset-delete/enter-password",
      );
      expect(result).toBe(mockReply);
    });

    it("should render error when no code provided", async () => {
      mockRequest.body = {};
      mockRequest.i18n = {
        t: vi
          .fn()
          .mockReturnValue(
            'Invalid key: Expected "code" but received undefined',
          ),
      } as any;

      const result = await verifyEmailAddressPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/verifyEmailAddress.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            code: expect.objectContaining({
              text: 'Invalid key: Expected "code" but received undefined',
              href: "#code",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: 'Invalid key: Expected "code" but received undefined',
              href: "#code",
            }),
          ]),
          resendCodeLinkUrl: "/reset-delete/resend-email-code",
          emailAddress: "test@example.com",
          backLink: "/reset-delete/start",
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should render error when code is not 6 characters", async () => {
      mockRequest.body = { code: "123" };
      mockRequest.i18n = {
        t: vi.fn().mockReturnValue("Code must be 6 characters"),
      } as any;

      const result = await verifyEmailAddressPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/verifyEmailAddress.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            code: expect.objectContaining({
              text: "Code must be 6 characters",
              href: "#code",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: "Code must be 6 characters",
              href: "#code",
            }),
          ]),
          resendCodeLinkUrl: "/reset-delete/resend-email-code",
          emailAddress: "test@example.com",
          backLink: "/reset-delete/start",
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should render error when code contains non-digits", async () => {
      mockRequest.body = { code: "12345a" };
      mockRequest.i18n = {
        t: vi.fn().mockReturnValue("Code must contain only digits"),
      } as any;

      const result = await verifyEmailAddressPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/verifyEmailAddress.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            code: expect.objectContaining({
              text: "Code must contain only digits",
              href: "#code",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: "Code must contain only digits",
              href: "#code",
            }),
          ]),
          resendCodeLinkUrl: "/reset-delete/resend-email-code",
          emailAddress: "test@example.com",
          backLink: "/reset-delete/start",
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should render error when code is not a string", async () => {
      mockRequest.body = { code: 123456 };
      mockRequest.i18n = {
        t: vi
          .fn()
          .mockReturnValue("Invalid type: Expected string but received 123456"),
      } as any;

      const result = await verifyEmailAddressPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/verifyEmailAddress.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            code: expect.objectContaining({
              text: "Invalid type: Expected string but received 123456",
              href: "#code",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: "Invalid type: Expected string but received 123456",
              href: "#code",
            }),
          ]),
          resendCodeLinkUrl: "/reset-delete/resend-email-code",
          emailAddress: "test@example.com",
          backLink: "/reset-delete/start",
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should render error when code is empty string", async () => {
      mockRequest.body = { code: "" };
      mockRequest.i18n = {
        t: vi.fn().mockReturnValue("Code cannot be empty"),
      } as any;

      const result = await verifyEmailAddressPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/verifyEmailAddress.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            code: expect.objectContaining({
              text: "Code cannot be empty",
              href: "#code",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: "Code cannot be empty",
              href: "#code",
            }),
          ]),
          resendCodeLinkUrl: "/reset-delete/resend-email-code",
          emailAddress: "test@example.com",
          backLink: "/reset-delete/start",
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should render error when request body is not an object", async () => {
      mockRequest.body = "invalid";
      mockRequest.i18n = {
        t: vi
          .fn()
          .mockReturnValue(
            'Invalid type: Expected Object but received "invalid"',
          ),
      } as any;

      const result = await verifyEmailAddressPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/verifyEmailAddress.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            "": expect.objectContaining({
              text: 'Invalid type: Expected Object but received "invalid"',
              href: "#",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: 'Invalid type: Expected Object but received "invalid"',
              href: "#",
            }),
          ]),
          resendCodeLinkUrl: "/reset-delete/resend-email-code",
          emailAddress: "test@example.com",
          backLink: "/reset-delete/start",
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should throw if journey states are not available", async () => {
      delete mockReply.journeyStates;

      await expect(
        verifyEmailAddressPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });

    it("should throw if account-delete journey state is not available", async () => {
      mockReply.journeyStates = {};

      await expect(
        verifyEmailAddressPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });

    it("should throw if session claims are not available", async () => {
      mockRequest.body = { code: "123456" };
      mockRequest.i18n = { t: vi.fn().mockReturnValue("Mock error") } as any;
      delete mockRequest.session;

      await expect(
        verifyEmailAddressPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });

    it("should render error when checkOTP returns valid: false", async () => {
      mockRequest.body = { code: "123456" };
      mockRequest.i18n = {
        t: vi.fn().mockReturnValue("Incorrect verification code"),
      } as any;
      mockCheckOTP.mockResolvedValue({
        success: true,
        result: { valid: false },
      });

      const result = await verifyEmailAddressPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockCheckOTP).toHaveBeenCalledWith({
        publicSubjectId: "test-public_sub-123",
        otp: "123456",
        source: "account-delete",
      });
      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/verifyEmailAddress.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            code: expect.objectContaining({
              text: "Incorrect verification code",
              href: "#code",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: "Incorrect verification code",
              href: "#code",
            }),
          ]),
          resendCodeLinkUrl: "/reset-delete/resend-email-code",
          emailAddress: "test@example.com",
          backLink: "/reset-delete/start",
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should send lockedOutSecurityCodeEnteredTooManyTimes event and redirect when TooManyIncorrectOTPsEntered", async () => {
      mockRequest.body = { code: "123456" };
      mockRequest.i18n = { t: vi.fn().mockReturnValue("Mock error") } as any;
      mockCheckOTP.mockResolvedValue({
        success: false,
        error: "TooManyIncorrectOTPsEntered",
      });

      const result = await verifyEmailAddressPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockAddDimensions).toHaveBeenCalledWith({
        type: "TooManyIncorrectOTPsEntered",
      });
      expect(mockAddMetric).toHaveBeenCalledWith(
        "Lockout",
        expect.anything(),
        1,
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
  });
});
