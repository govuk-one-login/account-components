import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
  beforeAll,
  afterAll,
} from "vitest";
import type { verifyJwt as verifyJwtForType } from "./verifyJwt.js";
import { ErrorResponse, addAuthorizeErrorMetric } from "./common.js";
import {
  JOSEAlgNotAllowed,
  JOSEError,
  JWKInvalid,
  JWKSInvalid,
  JWKSMultipleMatchingKeys,
  JWKSNoMatchingKey,
  JWKSTimeout,
  JWSInvalid,
  JWSSignatureVerificationFailed,
  JWTClaimValidationFailed,
  JWTExpired,
  JWTInvalid,
} from "jose/errors";
import * as v from "valibot";
import type { FastifyReply } from "fastify";
import { logger } from "../../../../../commons/utils/logger/index.js";

const ORIGINAL_ENV = { ...process.env };

vi.mock(import("./common.js"), async () => {
  process.env["AUTHORIZE_ERROR_PAGE_URL"] = "https://example.com/error";
  const actual = await vi.importActual("./common.js");
  return {
    ...actual,
    addAuthorizeErrorMetric: vi.fn(),
  };
});

// @ts-expect-error
vi.mock(import("../../../../../commons/utils/logger/index.js"), () => ({
  logger: { warn: vi.fn(), error: vi.fn() },
}));

const mockGetSafeValibotIssues = vi.hoisted(() =>
  vi.fn().mockReturnValue("mocked-issues"),
);

vi.mock(
  import("../../../../../commons/utils/getSafeValibotIssues/index.js"),
  () => ({
    getSafeValibotIssues: mockGetSafeValibotIssues,
  }),
);

// @ts-expect-error
vi.mock(import("../../../../../commons/utils/metrics/index.js"), () => ({
  metrics: { addMetadata: vi.fn() },
}));

import { metrics } from "../../../../../commons/utils/metrics/index.js";

const mockJwtVerify = vi.fn();
const mockCreateRemoteJWKSet = vi.fn();
const mockDecodeProtectedHeader = vi.fn();

vi.mock(import("jose"), () => ({
  jwtVerify: mockJwtVerify,
  createRemoteJWKSet: mockCreateRemoteJWKSet,
  decodeProtectedHeader: mockDecodeProtectedHeader,
}));

const mockGetClaimsSchema = vi.fn();

vi.mock(import("../../../utils/getClaimsSchema.js"), () => ({
  getClaimsSchema: mockGetClaimsSchema,
}));

vi.mock(import("../../../../../commons/utils/getAppConfig/index.js"), () => ({
  getAppConfig: vi.fn().mockResolvedValue({
    jwks_cache_max_age: 60000,
    jwks_http_timeout: 2500,
  }),
}));

const mockJourneys = vi.fn();

// @ts-expect-error
vi.mock(import("../../../journeys/utils/config.js"), () => ({
  journeys: new Proxy(
    {},
    {
      get: () => mockJourneys,
    },
  ),
}));

let verifyJwt: typeof verifyJwtForType;

describe("verifyJwt", () => {
  const signedJwt = "test.jwt.token";
  const client = {
    client_id: "test-client",
    jwks_uri: "https://example.com/.well-known/jwks.json",
    scope: "openid",
    redirect_uris: ["https://example.com/callback"],
    client_name: "Test Client",
    consider_user_logged_in: false,
  };
  const redirectUri = "https://example.com/callback";
  const scope = "openid";
  const state = "test-state";
  const reply = {
    redirect: vi.fn(),
  } as unknown as FastifyReply;

  beforeAll(async () => {
    const verifyJwtModule = await import("./verifyJwt.js");
    verifyJwt = verifyJwtModule.verifyJwt;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateRemoteJWKSet.mockReturnValue("mock-jwks");
    mockDecodeProtectedHeader.mockReturnValue({
      kid: "test-kid",
      alg: "ES256",
    });
  });

  afterAll(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("verifies JWT with ES256 algorithm", async () => {
    const payload = { sub: "user123", aud: "test-client", scope: "openid" };
    const claimsSchema = v.object({
      sub: v.string(),
      aud: v.string(),
      scope: v.string(),
    });

    mockJwtVerify.mockResolvedValue({ payload });
    mockGetClaimsSchema.mockReturnValue(claimsSchema);
    mockJourneys.mockResolvedValue({ requiredClaims: [] });

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toStrictEqual(payload);
    expect(mockJwtVerify).toHaveBeenCalledWith(signedJwt, "mock-jwks", {
      algorithms: ["ES256", "RS256", "RS512"],
    });
  });

  it("returns ErrorResponse when JWT header is missing kid", async () => {
    mockDecodeProtectedHeader.mockReturnValue({ alg: "ES256" }); // Missing kid

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1004");
  });

  it("returns ErrorResponse when JWT verification fails with JWKSTimeout", async () => {
    mockJwtVerify.mockRejectedValue(new JWKSTimeout());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=unauthorized_client");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E2001");
  });

  it("returns ErrorResponse when JWT verification fails with JWKSInvalid", async () => {
    mockJwtVerify.mockRejectedValue(new JWKSInvalid());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=unauthorized_client");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E2002");
  });

  it("returns ErrorResponse when JWT verification fails with JWKSNoMatchingKey", async () => {
    mockJwtVerify.mockRejectedValue(new JWKSNoMatchingKey());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=unauthorized_client");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E2003");
  });

  it("returns ErrorResponse when JWT verification fails with JWKSMultipleMatchingKeys", async () => {
    mockJwtVerify.mockRejectedValue(new JWKSMultipleMatchingKeys());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=unauthorized_client");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E2004");
  });

  it("returns ErrorResponse when JWT verification fails with JWKInvalid", async () => {
    mockJwtVerify.mockRejectedValue(new JWKInvalid());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=unauthorized_client");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E2005");
  });

  it("returns ErrorResponse when JWT verification fails with JOSEAlgNotAllowed", async () => {
    mockJwtVerify.mockRejectedValue(new JOSEAlgNotAllowed());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1001");
  });

  it("returns ErrorResponse when JWT verification fails with JWSInvalid", async () => {
    mockJwtVerify.mockRejectedValue(new JWSInvalid());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1002");
  });

  it("returns ErrorResponse when JWT verification fails with JWSSignatureVerificationFailed", async () => {
    mockJwtVerify.mockRejectedValue(new JWSSignatureVerificationFailed());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1003");
  });

  it("returns ErrorResponse when JWT verification fails with JWTInvalid", async () => {
    mockJwtVerify.mockRejectedValue(new JWTInvalid());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1004");
  });

  it("returns ErrorResponse when JWT verification fails with JWTExpired", async () => {
    const expiredError = new JWTExpired("", {});
    expiredError.payload = { exp: 1234567890 };
    mockJwtVerify.mockRejectedValue(expiredError);

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1005");
    expect(vi.mocked(logger.warn)).toHaveBeenCalledWith("JWTExpired", {
      client_id: client.client_id,
      message: expect.any(String),
      name: expect.any(String),
      cause: expect.anything(),
      stack: expect.any(String),
      jose_error_code: expect.any(String),
      exp: new Date(1234567890 * 1000).toISOString(),
      current_datetime: expect.any(String),
    });
  });

  it("returns ErrorResponse when JWT verification fails with JWTClaimValidationFailed", async () => {
    mockJwtVerify.mockRejectedValue(new JWTClaimValidationFailed("", {}));

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1006");
  });

  it("returns ErrorResponse when claims validation fails", async () => {
    const payload = { sub: "user123" };
    const claimsSchema = v.object({ sub: v.string(), aud: v.string() });

    mockJwtVerify.mockResolvedValue({ payload });
    mockGetClaimsSchema.mockReturnValue(claimsSchema);

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1008");
    expect(mockGetSafeValibotIssues).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ kind: "schema" })]),
    );
    expect(vi.mocked(logger.error)).toHaveBeenCalledWith(
      "InvalidRequestObject",
      {
        client_id: client.client_id,
        issues: "mocked-issues",
      },
    );
  });

  it("returns ErrorResponse when required claims are missing", async () => {
    const payload = { sub: "user123", aud: "test-client", scope: "openid" };
    const claimsSchema = v.object({
      sub: v.string(),
      aud: v.string(),
      scope: v.string(),
    });

    mockJwtVerify.mockResolvedValue({ payload });
    mockGetClaimsSchema.mockReturnValue(claimsSchema);
    mockJourneys.mockResolvedValue({
      requiredClaims: ["account_management_api_access_token"],
    });

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1013");
    expect(addAuthorizeErrorMetric).toHaveBeenCalledWith(
      "RequiredClaimsMissing",
    );
  });

  it("works without state parameter", async () => {
    const payload = { sub: "user123", aud: "test-client", scope: "openid" };
    const claimsSchema = v.object({
      sub: v.string(),
      aud: v.string(),
      scope: v.string(),
    });

    mockJwtVerify.mockResolvedValue({ payload });
    mockGetClaimsSchema.mockReturnValue(claimsSchema);
    mockJourneys.mockResolvedValue({ requiredClaims: [] });

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
    );

    expect(result).toStrictEqual(payload);
    expect(mockGetClaimsSchema).toHaveBeenCalledWith(
      addAuthorizeErrorMetric,
      client,
      redirectUri,
      scope,
      undefined,
    );
  });

  it("returns ErrorResponse when JWT verification fails with JOSEError", async () => {
    const joseError = new JOSEError();
    joseError.code = "ERR_JOSE_GENERIC";
    mockJwtVerify.mockRejectedValue(joseError);

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=invalid_request");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E1007");
    expect(vi.mocked(metrics.addMetadata)).toHaveBeenCalledWith(
      "jose_error_code",
      "ERR_JOSE_GENERIC",
    );
  });

  it("returns ErrorResponse when JWT verification fails with unknown error", async () => {
    mockJwtVerify.mockRejectedValue(new Error("Unknown error"));

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=server_error");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E3002");
  });

  it("returns ErrorResponse when JWT verification throws a non-Error value", async () => {
    mockJwtVerify.mockRejectedValue("a plain string throw");

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error=server_error");
    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain("error_description=E3002");
  });

  it("includes state in error response when provided", async () => {
    mockJwtVerify.mockRejectedValue(new JWTInvalid());

    const result = await verifyJwt(
      reply,
      signedJwt,
      client,
      redirectUri,
      scope,
      state,
    );

    expect(result).toBeInstanceOf(ErrorResponse);

    expect(
      vi.mocked((result as ErrorResponse).reply.redirect).mock.calls[0]?.[0],
    ).toContain(`state=${state}`);
  });
});
