import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FastifyRequest, FastifyReply } from "fastify";
import { LockoutType } from "../../../../../commons/utils/constants.js";
import { Scope } from "../../../../../commons/utils/commonTypes.js";

const mockGetLockouts = vi.fn();
const mockGetHandler = vi.fn();

// @ts-expect-error
vi.mock(
  import("../../../../../commons/utils/apiClients/internalApiClient.js"),
  () => ({
    InternalApiClient: vi.fn().mockImplementation(function () {
      return { getLockouts: mockGetLockouts };
    }),
  }),
);

const { handleLockoutGetRoute } = await import("./handleLockoutGetRoute.js");

describe("handleLockoutGetRoute", () => {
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
      redirect: vi.fn().mockReturnThis(),
      journeyStates: {
        "account-delete": { send: vi.fn() },
      } as unknown as FastifyReply["journeyStates"],
    } as unknown as Partial<FastifyReply>;
  });

  it("delegates to handler when lockout exists", async () => {
    mockGetLockouts.mockResolvedValue({
      success: true,
      result: [{ type: LockoutType.TooManyOTPsRequested }],
    });

    await handleLockoutGetRoute(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      LockoutType.TooManyOTPsRequested,
      vi.fn().mockResolvedValue({ getHandler: mockGetHandler }),
    );

    expect(mockGetHandler).toHaveBeenCalledWith(mockRequest, mockReply);
    expect(mockReply.redirect).not.toHaveBeenCalled();
  });

  it("sends returnToStateBeforeLockout and redirects to introduction when no lockouts", async () => {
    mockGetLockouts.mockResolvedValue({ success: true, result: [] });

    const result = await handleLockoutGetRoute(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      LockoutType.TooManyOTPsRequested,
      vi.fn(),
    );

    expect(
      mockReply.journeyStates?.[Scope.accountDelete]?.send,
    ).toHaveBeenCalledWith({ type: "returnToStateBeforeLockout" });
    expect(mockReply.redirect).toHaveBeenCalledWith("/reset-delete/start");
    expect(mockGetHandler).not.toHaveBeenCalled();
    expect(result).toBe(mockReply);
  });

  it("passes the correct lockout type to getLockouts", async () => {
    mockGetLockouts.mockResolvedValue({
      success: true,
      result: [{ type: LockoutType.TooManyIncorrectPasswordsEntered }],
    });

    await handleLockoutGetRoute(
      mockRequest as FastifyRequest,
      mockReply as FastifyReply,
      LockoutType.TooManyIncorrectPasswordsEntered,
      vi.fn().mockResolvedValue({ getHandler: mockGetHandler }),
    );

    expect(mockGetLockouts).toHaveBeenCalledWith({
      publicSubjectId: "test-public-sub",
      source: "account-delete",
      type: LockoutType.TooManyIncorrectPasswordsEntered,
    });
  });

  it("throws when getLockouts returns an error", async () => {
    mockGetLockouts.mockResolvedValue({ success: false, error: "SomeError" });

    await expect(
      handleLockoutGetRoute(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        LockoutType.TooManyOTPsRequested,
        vi.fn(),
      ),
    ).rejects.toThrow("SomeError");
  });

  it("throws if session claims are not available", async () => {
    delete mockRequest.session;

    await expect(
      handleLockoutGetRoute(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        LockoutType.TooManyOTPsRequested,
        vi.fn(),
      ),
    ).rejects.toThrow();
  });

  it("throws if journeyStates are not available when returning to journey", async () => {
    mockGetLockouts.mockResolvedValue({ success: true, result: [] });
    delete mockReply.journeyStates;

    await expect(
      handleLockoutGetRoute(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        LockoutType.TooManyOTPsRequested,
        vi.fn(),
      ),
    ).rejects.toThrow();
  });

  it("throws if account-delete journey state is not available when returning to journey", async () => {
    mockGetLockouts.mockResolvedValue({ success: true, result: [] });
    mockReply.journeyStates = {};

    await expect(
      handleLockoutGetRoute(
        mockRequest as FastifyRequest,
        mockReply as FastifyReply,
        LockoutType.TooManyOTPsRequested,
        vi.fn(),
      ),
    ).rejects.toThrow();
  });
});
