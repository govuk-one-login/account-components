import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { LockoutType } from "../../../../commons/utils/constants.js";
import { accountDelete } from "./index.js";

const mockHandleLockoutGetRoute = vi.fn();
const mockIntroductionGetHandler = vi.fn();
const mockIntroductionPostHandler = vi.fn();
const mockResendEmailVerificationCodeGetHandler = vi.fn();
const mockResendEmailVerificationCodePostHandler = vi.fn();
const mockVerifyEmailAddressGetHandler = vi.fn();
const mockVerifyEmailAddressPostHandler = vi.fn();
const mockEnterPasswordGetHandler = vi.fn();
const mockEnterPasswordPostHandler = vi.fn();
const mockConfirmGetHandler = vi.fn();
const mockConfirmPostHandler = vi.fn();

vi.mock(import("./utils/handleLockoutGetRoute.js"), () => ({
  handleLockoutGetRoute: mockHandleLockoutGetRoute,
}));

vi.mock(import("./handlers/introduction.js"), () => ({
  introductionGetHandler: mockIntroductionGetHandler,
  introductionPostHandler: mockIntroductionPostHandler,
}));

vi.mock(import("./handlers/resendEmailVerificationCode.js"), () => ({
  resendEmailVerificationCodeGetHandler:
    mockResendEmailVerificationCodeGetHandler,
  resendEmailVerificationCodePostHandler:
    mockResendEmailVerificationCodePostHandler,
}));

vi.mock(import("./handlers/verifyEmailAddress.js"), () => ({
  verifyEmailAddressGetHandler: mockVerifyEmailAddressGetHandler,
  verifyEmailAddressPostHandler: mockVerifyEmailAddressPostHandler,
}));

vi.mock(import("./handlers/enterPassword.js"), () => ({
  enterPasswordGetHandler: mockEnterPasswordGetHandler,
  enterPasswordPostHandler: mockEnterPasswordPostHandler,
}));

vi.mock(import("./handlers/confirm.js"), () => ({
  confirmGetHandler: mockConfirmGetHandler,
  confirmPostHandler: mockConfirmPostHandler,
}));

describe("accountDelete", () => {
  let mockFastify: FastifyInstance;
  let mockGet: ReturnType<typeof vi.fn>;
  let mockPost: ReturnType<typeof vi.fn>;
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockGet = vi.fn();
    mockPost = vi.fn();
    mockFastify = {
      get: mockGet,
      post: mockPost,
    } as unknown as FastifyInstance;
    mockRequest = {};
    mockReply = {};
  });

  it("registers all routes", () => {
    accountDelete(mockFastify);

    expect(mockGet).toHaveBeenCalledTimes(8);
    expect(mockPost).toHaveBeenCalledTimes(5);
  });

  describe.each([
    {
      label: "introduction",
      path: "/reset-delete/start",
      getHandler: mockIntroductionGetHandler,
      postHandler: mockIntroductionPostHandler,
    },
    {
      label: "resendEmailVerificationCode",
      path: "/reset-delete/resend-email-code",
      getHandler: mockResendEmailVerificationCodeGetHandler,
      postHandler: mockResendEmailVerificationCodePostHandler,
    },
    {
      label: "verifyEmailAddress",
      path: "/reset-delete/check-email",
      getHandler: mockVerifyEmailAddressGetHandler,
      postHandler: mockVerifyEmailAddressPostHandler,
    },
    {
      label: "enterPassword",
      path: "/reset-delete/enter-password",
      getHandler: mockEnterPasswordGetHandler,
      postHandler: mockEnterPasswordPostHandler,
    },
    {
      label: "confirm",
      path: "/reset-delete/confirm",
      getHandler: mockConfirmGetHandler,
      postHandler: mockConfirmPostHandler,
    },
  ])("$label", ({ path, getHandler, postHandler }) => {
    it("registers GET and POST routes", () => {
      accountDelete(mockFastify);

      expect(mockGet).toHaveBeenCalledWith(path, expect.any(Function));
      expect(mockPost).toHaveBeenCalledWith(path, expect.any(Function));
    });

    it("gET handler delegates to the correct handler", async () => {
      accountDelete(mockFastify);
      const handler = mockGet.mock.calls.find(([p]) => p === path)?.[1] as (
        req: FastifyRequest,
        rep: FastifyReply,
      ) => Promise<void>;
      await handler(mockRequest as FastifyRequest, mockReply as FastifyReply);

      expect(getHandler).toHaveBeenCalledWith(mockRequest, mockReply);
    });

    it("pOST handler delegates to the correct handler", async () => {
      accountDelete(mockFastify);
      const handler = mockPost.mock.calls.find(([p]) => p === path)?.[1] as (
        req: FastifyRequest,
        rep: FastifyReply,
      ) => Promise<void>;
      await handler(mockRequest as FastifyRequest, mockReply as FastifyReply);

      expect(postHandler).toHaveBeenCalledWith(mockRequest, mockReply);
    });
  });

  describe.each([
    {
      label: "lockedOutSecurityCodeRequestedTooManyTimes",
      path: "/reset-delete/security-code-requested-too-many-times",
      lockoutType: LockoutType.TooManyOTPsRequested,
    },
    {
      label: "lockedOutSecurityCodeEnteredTooManyTimes",
      path: "/reset-delete/security-code-entered-exceeded",
      lockoutType: LockoutType.TooManyIncorrectOTPsEntered,
    },
    {
      label: "lockedOutPasswordEnteredTooManyTimes",
      path: "/reset-delete/password-entered-exceeded",
      lockoutType: LockoutType.TooManyIncorrectPasswordsEntered,
    },
  ])("$label", ({ path, lockoutType }) => {
    it("registers GET route", () => {
      accountDelete(mockFastify);

      expect(mockGet).toHaveBeenCalledWith(path, expect.any(Function));
    });

    it("gET handler delegates to handleLockoutGetRoute with correct lockout type", async () => {
      accountDelete(mockFastify);
      const handler = mockGet.mock.calls.find(([p]) => p === path)?.[1] as (
        req: FastifyRequest,
        rep: FastifyReply,
      ) => Promise<void>;
      await handler(mockRequest as FastifyRequest, mockReply as FastifyReply);

      expect(mockHandleLockoutGetRoute).toHaveBeenCalledWith(
        mockRequest,
        mockReply,
        lockoutType,
        expect.any(Function),
      );
    });
  });
});
