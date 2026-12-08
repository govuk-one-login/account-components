import * as v from "valibot";
import { logger } from "../../../../../commons/utils/logger/index.js";
import { metrics } from "../../../../../commons/utils/metrics/index.js";
import {
  addAuthorizeErrorMetric,
  ErrorResponse,
  getRedirectToClientRedirectUriResponse,
} from "./common.js";
import type { JWTPayload } from "jose";
import { jwtVerify, createRemoteJWKSet, decodeProtectedHeader } from "jose";
import {
  JWTExpired,
  JOSEError,
  JWKSInvalid,
  JWKSNoMatchingKey,
  JWKSMultipleMatchingKeys,
  JWKInvalid,
  JOSEAlgNotAllowed,
  JWSInvalid,
  JWSSignatureVerificationFailed,
  JWTInvalid,
  JWTClaimValidationFailed,
  JWKSTimeout,
} from "jose/errors";
import type { ClientEntry } from "../../../../../config/schema/types.js";
import { authorizeErrors } from "../../../utils/authorizeErrors.js";
import { getClaimsSchema } from "../../../utils/getClaimsSchema.js";
import assert from "node:assert";
import { getAppConfig } from "../../../../../commons/utils/getAppConfig/index.js";
import type { FastifyReply } from "fastify";
import { jwtVerifyAlgorithms } from "../../../../../commons/utils/constants.js";
import { journeys } from "../../../journeys/utils/config.js";
import { getSafeValibotIssues } from "../../../../../commons/utils/getSafeValibotIssues/index.js";

type JoseErrorClass = new (...args: never[]) => JOSEError;

const jwtErrorMap: [
  JoseErrorClass,
  keyof typeof authorizeErrors,
  "error" | "warn",
][] = [
  [JWKSTimeout, "jwksTimeout", "error"],
  [JWKSInvalid, "jwksInvalid", "error"],
  [JWKSNoMatchingKey, "jwksNoMatchingKey", "error"],
  [JWKSMultipleMatchingKeys, "jwksMultipleMatchingKeys", "error"],
  [JWKInvalid, "jwkInvalid", "error"],
  [JOSEAlgNotAllowed, "algNotAllowed", "error"],
  [JWSInvalid, "jwsInvalid", "error"],
  [JWSSignatureVerificationFailed, "jwsSignatureVerificationFailed", "error"],
  [JWTInvalid, "jwtInvalid", "error"],
  [JWTExpired, "jwtExpired", "warn"],
  [JWTClaimValidationFailed, "jwtClaimValidationFailed", "error"],
];

const handleJwtError = (
  reply: FastifyReply,
  error: unknown,
  client: ClientEntry,
  redirectUri: string,
  state?: string,
) => {
  assert.ok(error instanceof Error);

  const matched = jwtErrorMap.find(([cls]) => error instanceof cls);
  if (matched) {
    const [, authorizeErrorKey, logLevel] = matched;
    const metricName = error.constructor.name;
    if (logLevel === "warn" && error instanceof JWTExpired) {
      logger.warn(metricName, {
        client_id: client.client_id,
        exp: new Date(Number(error.payload.exp) * 1000).toISOString(),
        current_datetime: new Date().toISOString(),
      });
    } else {
      logger.error(metricName, { client_id: client.client_id });
    }
    addAuthorizeErrorMetric(metricName);
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors[authorizeErrorKey],
        state,
      ),
    );
  }

  if (error instanceof JOSEError) {
    logger.error("JOSEError", {
      client_id: client.client_id,
      jose_error_code: error.code,
      jose_error_message: error.message,
      jose_error_name: error.name,
      jose_error_cause: error.cause,
      jose_error_stack: error.stack,
    });
    metrics.addMetadata("jose_error_code", error.code);
    addAuthorizeErrorMetric("JOSEError");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.verifyJwtError,
        state,
      ),
    );
  }

  logger.error("VerifyJwtUnknownError", { client_id: client.client_id, error });
  addAuthorizeErrorMetric("VerifyJwtUnknownError");
  return new ErrorResponse(
    getRedirectToClientRedirectUriResponse(
      reply,
      redirectUri,
      authorizeErrors.verifyJwtUnknownError,
      state,
    ),
  );
};

const verify = async (
  reply: FastifyReply,
  signedJwt: string,
  client: ClientEntry,
  redirectUri: string,
  state?: string,
) => {
  let payload: JWTPayload;

  const appConfig = await getAppConfig();

  try {
    const header = decodeProtectedHeader(signedJwt);
    if (!header.kid) {
      logger.error("JWTMissingKid");
      addAuthorizeErrorMetric("JWTMissingKid");
      return new ErrorResponse(
        getRedirectToClientRedirectUriResponse(
          reply,
          redirectUri,
          authorizeErrors.jwtInvalid,
          state,
        ),
      );
    }

    const jwks = createRemoteJWKSet(new URL(client.jwks_uri), {
      cacheMaxAge: appConfig.jwks_cache_max_age,
      timeoutDuration: appConfig.jwks_http_timeout,
    });

    payload = (
      await jwtVerify(signedJwt, jwks, {
        algorithms: jwtVerifyAlgorithms,
      })
    ).payload;
  } catch (error) {
    return handleJwtError(reply, error, client, redirectUri, state);
  }

  return payload;
};

const checkClaims = async (
  reply: FastifyReply,
  payload: JWTPayload,
  client: ClientEntry,
  redirectUri: string,
  scope: string,
  state?: string,
) => {
  const claimsSchema = getClaimsSchema(
    addAuthorizeErrorMetric,
    client,
    redirectUri,
    scope,
    state,
  );

  const claimsResult = v.safeParse(claimsSchema, payload, {
    abortEarly: false,
  });

  if (!claimsResult.success) {
    logger.error("InvalidRequestObject", {
      client_id: client.client_id,
      issues: getSafeValibotIssues(claimsResult.issues),
    });
    addAuthorizeErrorMetric("InvalidRequestObject");

    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.invalidClaims,
        state,
      ),
    );
  }

  const journey = await journeys[claimsResult.output.scope]();

  const missingRequiredClaims = journey.requiredClaims.filter((claim) => {
    return claimsResult.output[claim] === undefined;
  });

  if (missingRequiredClaims.length) {
    logger.error("RequiredClaimsMissing", {
      client_id: client.client_id,
      missing_required_claims: missingRequiredClaims,
    });
    addAuthorizeErrorMetric("RequiredClaimsMissing");

    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.requiredClaimsMissing,
        state,
      ),
    );
  }

  return claimsResult.output;
};

export const verifyJwt = async (
  reply: FastifyReply,
  signedJwt: string,
  client: ClientEntry,
  redirectUri: string,
  scope: string,
  state?: string,
) => {
  const verifyResult = await verify(
    reply,
    signedJwt,
    client,
    redirectUri,
    state,
  );

  if (verifyResult instanceof ErrorResponse) {
    return verifyResult;
  }

  const checkClaimsResult = await checkClaims(
    reply,
    verifyResult,
    client,
    redirectUri,
    scope,
    state,
  );

  return checkClaimsResult;
};
