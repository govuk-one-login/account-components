import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FastifyRequest, FastifyReply } from "fastify";
import { Scope } from "../../../../../commons/utils/commonTypes.js";

const mockCheckPassword = vi.fn();
const mockStartJourneyAction = vi.fn().mockResolvedValue(undefined);
const mockCompleteJourneyActionSuccessfully = vi
  .fn()
  .mockResolvedValue(undefined);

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

vi.mock(import("../../utils/journeyActions.js"), () => ({
  startJourneyAction: mockStartJourneyAction,
  completeJourneyActionSuccessfully: mockCompleteJourneyActionSuccessfully,
}));

// @ts-expect-error
vi.mock(
  import("../../../../../commons/utils/apiClients/internalApiClient.js"),
  () => ({
    InternalApiClient: vi.fn().mockImplementation(function () {
      return {
        checkPassword: mockCheckPassword,
      };
    }),
  }),
);

const { enterPasswordGetHandler, enterPasswordPostHandler } =
  await import("./enterPassword.js");

describe("enterPassword handlers", () => {
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockRequest = {
      session: {
        // @ts-expect-error
        claims: {
          internal_api_access_token: "test-token",
          account_data_api_access_token: "test-adapi-token",
          email: "test@example.com",
          public_sub: "test-public-sub",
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

  describe("enterPasswordGetHandler", () => {
    it("should call startJourneyAction, then render enter password template", async () => {
      const result = await enterPasswordGetHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockStartJourneyAction).toHaveBeenCalledWith(
        { action: "verify-password" },
        mockRequest,
        mockReply,
      );
      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/enterPassword.njk",
        undefined,
      );
      expect(result).toBe(mockReply);
    });

    it("should throw if reply.render is not available", async () => {
      delete mockReply.render;

      await expect(
        enterPasswordGetHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });
  });

  describe("enterPasswordPostHandler", () => {
    it("should check password, send authenticated event and redirect when valid password provided", async () => {
      mockRequest.body = { password: "validPassword123" }; // pragma: allowlist secret
      mockRequest.i18n = { t: vi.fn().mockReturnValue("Mock error") } as any;
      mockCheckPassword.mockResolvedValue({
        success: true,
        result: { valid: true },
      });

      const result = await enterPasswordPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockCheckPassword).toHaveBeenCalledWith({
        publicSubjectId: "test-public-sub",
        password: "validPassword123", // pragma: allowlist secret
        source: "account-delete",
        adapiAccessToken: "test-adapi-token",
      });
      expect(mockCompleteJourneyActionSuccessfully).toHaveBeenCalledWith(
        { action: "verify-password", details: {} },
        mockRequest,
        mockReply,
      );
      expect(
        mockReply.journeyStates?.[Scope.accountDelete]?.send,
      ).toHaveBeenCalledWith({
        type: "authenticated",
      });
      expect(mockReply.redirect).toHaveBeenCalledWith("/reset-delete/confirm");
      expect(result).toBe(mockReply);
    });

    it("should render error when no password provided", async () => {
      mockRequest.body = {};
      mockRequest.i18n = {
        t: vi
          .fn()
          .mockReturnValue(
            'Invalid key: Expected "password" but received undefined',
          ),
      } as any;

      const result = await enterPasswordPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/enterPassword.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            password: expect.objectContaining({
              text: 'Invalid key: Expected "password" but received undefined',
              href: "#password",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: 'Invalid key: Expected "password" but received undefined',
              href: "#password",
            }),
          ]),
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should render error when password is empty string", async () => {
      mockRequest.body = { password: "" };
      mockRequest.i18n = {
        t: vi.fn().mockImplementation((key: string) => {
          if (key === "journey:enterPassword.formErrors.empty") {
            return "Password cannot be empty";
          }
          return "Mock error";
        }),
      } as any;

      const result = await enterPasswordPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/enterPassword.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            password: expect.objectContaining({
              text: "Password cannot be empty",
              href: "#password",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: "Password cannot be empty",
              href: "#password",
            }),
          ]),
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should render error when checkPassword returns valid: false", async () => {
      mockRequest.body = { password: "wrongPassword" }; // pragma: allowlist secret
      mockRequest.i18n = {
        t: vi.fn().mockImplementation((key: string) => {
          if (key === "journey:enterPassword.formErrors.incorrect") {
            return "Incorrect password";
          }
          return "Mock error";
        }),
      } as any;
      mockCheckPassword.mockResolvedValue({
        success: true,
        result: { valid: false },
      });

      const result = await enterPasswordPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockCheckPassword).toHaveBeenCalledWith({
        publicSubjectId: "test-public-sub",
        password: "wrongPassword", // pragma: allowlist secret
        source: "account-delete",
        adapiAccessToken: "test-adapi-token",
      });
      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/enterPassword.njk",
        expect.objectContaining({
          errors: expect.objectContaining({
            password: expect.objectContaining({
              text: "Incorrect password",
              href: "#password",
            }),
          }),
          errorList: expect.arrayContaining([
            expect.objectContaining({
              text: "Incorrect password",
              href: "#password",
            }),
          ]),
        }),
      );
      expect(result).toBe(mockReply);
    });

    it("should throw if journey states are not available", async () => {
      delete mockReply.journeyStates;

      await expect(
        enterPasswordPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });

    it("should throw if account-delete journey state is not available", async () => {
      mockReply.journeyStates = {};

      await expect(
        enterPasswordPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });

    it("should throw if session claims are not available", async () => {
      delete mockRequest.session;
      mockRequest.body = { password: "validPassword123" }; // pragma: allowlist secret
      mockRequest.i18n = { t: vi.fn().mockReturnValue("Mock error") } as any;

      await expect(
        enterPasswordPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });

    it("should send lockedOutPasswordEnteredTooManyTimes event and redirect when TooManyIncorrectPasswordsEntered", async () => {
      mockRequest.body = { password: "invalidPassword123" }; // pragma: allowlist secret
      mockRequest.i18n = { t: vi.fn().mockReturnValue("Mock error") } as any;
      mockCheckPassword.mockResolvedValue({
        success: false,
        error: "TooManyIncorrectPasswordsEntered",
      });

      const result = await enterPasswordPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockAddDimensions).toHaveBeenCalledWith({
        type: "TooManyIncorrectPasswordsEntered",
      });
      expect(mockAddMetric).toHaveBeenCalledWith(
        "Lockout",
        expect.anything(),
        1,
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

    it("should throw error when checkPassword returns an unhandled error", async () => {
      mockRequest.body = { password: "validPassword123" }; // pragma: allowlist secret
      mockRequest.i18n = { t: vi.fn().mockReturnValue("Mock error") } as any;
      mockCheckPassword.mockResolvedValue({
        success: false,
        error: "UnexpectedError",
      });

      await expect(
        enterPasswordPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow("UnexpectedError");
    });
  });
});
