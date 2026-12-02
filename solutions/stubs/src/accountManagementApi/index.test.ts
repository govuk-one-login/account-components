import { describe, it, expect, vi, beforeEach } from "vitest";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { accountManagementApi } from "./index.js";

describe("accountManagementApi", () => {
  let mockApp: FastifyInstance;
  let mockRequest: Partial<FastifyRequest>;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    mockApp = {
      delete: vi.fn(),
    } as unknown as FastifyInstance;

    mockRequest = {
      headers: {},
    };
    mockReply = {
      send: vi.fn(),
      status: vi.fn(),
    };
  });

  it("should register routes", () => {
    accountManagementApi(mockApp);

    expect(mockApp.delete).toHaveBeenCalledTimes(1);
  });

  it("should return 204 for deleteAccount with valid headers", async () => {
    accountManagementApi(mockApp);

    mockRequest.headers = {
      "x-adapi-accesstoken": "test-adapi-access-token",
    };

    const registeredHandler = vi.mocked(mockApp.delete).mock
      .calls[0]![1] as unknown as (...args: any) => any;

    await registeredHandler(mockRequest, mockReply);

    expect(mockReply.status).toHaveBeenCalledWith(204);
    expect(mockReply.send).toHaveBeenCalledWith();
  });

  it("should return 401 for deleteAccount without x-adapi-accesstoken header", async () => {
    accountManagementApi(mockApp);

    const registeredHandler = vi.mocked(mockApp.delete).mock
      .calls[0]![1] as unknown as (...args: any) => any;

    await registeredHandler(mockRequest, mockReply);

    expect(mockReply.status).toHaveBeenCalledWith(401);
    expect(mockReply.send).toHaveBeenCalledWith();
  });
});
