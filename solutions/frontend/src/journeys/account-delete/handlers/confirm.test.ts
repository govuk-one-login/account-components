import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FastifyRequest, FastifyReply } from "fastify";

const mockDeleteAccount = vi.fn();
const mockCompleteJourney = vi.fn();
const mockCompleteJourneyActionSuccessfully = vi.fn();

// @ts-expect-error
vi.mock(
  import("../../../../../commons/utils/apiClients/accountManagementApiClient.js"),
  () => ({
    AccountManagementApiClient: vi.fn().mockImplementation(function () {
      return {
        deleteAccount: mockDeleteAccount,
      };
    }),
  }),
);

vi.mock(import("../../utils/completeJourney.js"), () => ({
  completeJourney: mockCompleteJourney,
}));

vi.mock(import("../../utils/journeyActions.js"), async (importOriginal) => ({
  ...(await importOriginal()),
  completeJourneyActionSuccessfully: mockCompleteJourneyActionSuccessfully,
}));

const { confirmGetHandler, confirmPostHandler } = await import("./confirm.js");

describe("confirm handlers", () => {
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockRequest = {
      session: {
        // @ts-expect-error
        claims: {
          account_management_api_access_token: "test-token",
          account_data_api_access_token: "test-adapi-token",
          public_sub: "test-public-sub",
          rp_client_id: "test-rp-client-id",
          redirect_uri: "https://example.com/callback",
          state: "test-state",
        },
      },
    };
    mockReply = {
      render: vi.fn().mockResolvedValue(undefined),
    };
  });

  describe("confirmGetHandler", () => {
    it("should render confirm template", async () => {
      process.env["CONTACT_URL"] = "https://example.com/contact";

      const result = await confirmGetHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockReply.render).toHaveBeenCalledWith(
        "journeys/account-delete/templates/confirm.njk",
        undefined,
      );
      expect(result).toBe(mockReply);
    });

    it("should throw if reply.render is not available", async () => {
      delete mockReply.render;

      await expect(
        confirmGetHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();
    });
  });

  describe("confirmPostHandler", () => {
    it("should delete account and complete journey when successful", async () => {
      // @ts-expect-error
      mockRequest.session.journeyActions = [
        { action: "temp-account-delete-action", startedAt: 123456 },
      ];
      mockDeleteAccount.mockResolvedValue({ success: true });
      mockCompleteJourney.mockResolvedValue(mockReply);

      const result = await confirmPostHandler(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
      );

      expect(mockDeleteAccount).toHaveBeenCalledWith(
        "test-adapi-token",
        "test-public-sub",
        "USER_INITIATED_SELF_SERVE",
        "test-rp-client-id",
      );
      expect(mockCompleteJourneyActionSuccessfully).toHaveBeenCalledWith(
        {
          action: "temp-account-delete-action",
          details: {},
        },
        mockRequest,
        mockReply,
      );
      expect(mockCompleteJourney).toHaveBeenCalledWith(
        mockRequest,
        mockReply,
        true,
      );
      expect(result).toBe(mockReply);
    });

    it("should throw error when deleteAccount fails", async () => {
      mockDeleteAccount.mockResolvedValue({
        success: false,
        error: "Failed to delete account",
      });

      await expect(
        confirmPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow("Failed to delete account");

      expect(mockDeleteAccount).toHaveBeenCalledWith(
        "test-adapi-token",
        "test-public-sub",
        "USER_INITIATED_SELF_SERVE",
        "test-rp-client-id",
      );
      expect(mockCompleteJourney).not.toHaveBeenCalled();
    });

    it("should throw error when session claims are missing", async () => {
      delete mockRequest.session;

      await expect(
        confirmPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();

      expect(mockDeleteAccount).not.toHaveBeenCalled();
      expect(mockCompleteJourney).not.toHaveBeenCalled();
    });

    it("should throw error when account_data_api_access_token is missing", async () => {
      // @ts-expect-error
      delete mockRequest.session.claims.account_data_api_access_token;

      await expect(
        confirmPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();

      expect(mockDeleteAccount).not.toHaveBeenCalled();
      expect(mockCompleteJourney).not.toHaveBeenCalled();
    });

    it("should throw error when rp_client_id is missing", async () => {
      // @ts-expect-error
      delete mockRequest.session.claims.rp_client_id;

      await expect(
        confirmPostHandler(
          mockRequest as FastifyRequest,
          mockReply as FastifyReply,
        ),
      ).rejects.toThrow();

      expect(mockDeleteAccount).not.toHaveBeenCalled();
      expect(mockCompleteJourney).not.toHaveBeenCalled();
    });
  });
});
