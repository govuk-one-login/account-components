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

const handleJwtError = (
  reply: FastifyReply,
  error: unknown,
  client: ClientEntry,
  redirectUri: string,
  state?: string,
) => {
  assert.ok(error instanceof Error);

  if (error instanceof JWKSTimeout) {
    logger.error("JWKSTimeout", { client_id: client.client_id });
    addAuthorizeErrorMetric("JWKSTimeout");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwksTimeout,
        state,
      ),
    );
  } else if (error instanceof JWKSInvalid) {
    logger.error("JWKSInvalid", { client_id: client.client_id });
    addAuthorizeErrorMetric("JWKSInvalid");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwksInvalid,
        state,
      ),
    );
  } else if (error instanceof JWKSNoMatchingKey) {
    logger.error("JWKSNoMatchingKey", { client_id: client.client_id });
    addAuthorizeErrorMetric("JWKSNoMatchingKey");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwksNoMatchingKey,
        state,
      ),
    );
  } else if (error instanceof JWKSMultipleMatchingKeys) {
    logger.error("JWKSMultipleMatchingKeys", { client_id: client.client_id });
    addAuthorizeErrorMetric("JWKSMultipleMatchingKeys");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwksMultipleMatchingKeys,
        state,
      ),
    );
  } else if (error instanceof JWKInvalid) {
    logger.error("JWKInvalid", { client_id: client.client_id });
    addAuthorizeErrorMetric("JWKInvalid");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwkInvalid,
        state,
      ),
    );
  } else if (error instanceof JOSEAlgNotAllowed) {
    logger.error("JOSEAlgNotAllowed", { client_id: client.client_id });
    addAuthorizeErrorMetric("JOSEAlgNotAllowed");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.algNotAllowed,
        state,
      ),
    );
  } else if (error instanceof JWSInvalid) {
    logger.error("JWSInvalid", { client_id: client.client_id });
    addAuthorizeErrorMetric("JWSInvalid");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwsInvalid,
        state,
      ),
    );
  } else if (error instanceof JWSSignatureVerificationFailed) {
    logger.error("JWSSignatureVerificationFailed", {
      client_id: client.client_id,
    });
    addAuthorizeErrorMetric("JWSSignatureVerificationFailed");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwsSignatureVerificationFailed,
        state,
      ),
    );
  } else if (error instanceof JWTInvalid) {
    logger.error("JWTInvalid", { client_id: client.client_id });
    addAuthorizeErrorMetric("JWTInvalid");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwtInvalid,
        state,
      ),
    );
  } else if (error instanceof JWTExpired) {
    logger.warn("JWTExpired", {
      client_id: client.client_id,
      exp:
        error instanceof JWTExpired
          ? new Date(Number(error.payload.exp) * 1000).toISOString()
          : undefined,
      current_datetime: new Date().toISOString(),
    });
    addAuthorizeErrorMetric("JWTExpired");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwtExpired,
        state,
      ),
    );
  } else if (error instanceof JWTClaimValidationFailed) {
    logger.error("JWTClaimValidationFailed", { client_id: client.client_id });
    addAuthorizeErrorMetric("JWTClaimValidationFailed");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.jwtClaimValidationFailed,
        state,
      ),
    );
  } else {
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

    logger.error("VerifyJwtUnknownError", {
      client_id: client.client_id,
      error,
    });
    addAuthorizeErrorMetric("VerifyJwtUnknownError");
    return new ErrorResponse(
      getRedirectToClientRedirectUriResponse(
        reply,
        redirectUri,
        authorizeErrors.verifyJwtUnknownError,
        state,
      ),
    );
  }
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
