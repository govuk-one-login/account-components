import assert from "node:assert";
import { type FastifyInstance } from "fastify";
import { metrics } from "../../metrics/index.js";

import { MetricUnit } from "@aws-lambda-powertools/metrics";
import { isFastifyError } from "../isFastifyError/index.js";
import { ExpectedError } from "../../ExpectedError/index.js";

type ErrorHandler = Parameters<FastifyInstance["setErrorHandler"]>[0];

export const onError = async (
  error: Parameters<ErrorHandler>[0],
  request: Parameters<ErrorHandler>[1],
  reply: Parameters<ErrorHandler>[2],
  pathToTemplate?: string,
): Promise<ReturnType<ErrorHandler>> => {
  const msg = "ERROR_CAUGHT_BY_GLOBAL_ERROR_HANDLER";

  let logger = request.log.error;
  let statusCode = 500;

  if (isFastifyError(error) && error.code.startsWith("FST_CSRF_")) {
    logger = request.log.warn;
    statusCode = 403;
  }

  if (isFastifyError(error) && error.code === "FST_ERR_CTP_EMPTY_JSON_BODY") {
    logger = request.log.warn;
    statusCode = 400;
  }

  if (error instanceof ExpectedError) {
    logger = request.log.warn;
    statusCode = error.statusCode ?? 200;
  }

  logger(error, msg);
  metrics.addMetric(msg, MetricUnit.Count, 1);

  reply.statusCode = statusCode;
  assert.ok(reply.render);
  if (pathToTemplate) {
    await reply.render(pathToTemplate);
  } else {
    reply.send("An error occurred");
  }
  return reply;
};
