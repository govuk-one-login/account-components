import { Metrics as PowertoolsMetrics } from "@aws-lambda-powertools/metrics";
import type { APIGatewayProxyHandler } from "../commonTypes.js";
import type {
  Dimensions,
  MetricsOptions,
} from "@aws-lambda-powertools/metrics/types";

class Metrics extends PowertoolsMetrics {
  private trackedDefaultDimensions: Dimensions;
  private trackedDimensions: Dimensions;

  constructor(options?: MetricsOptions) {
    super(options);
    this.trackedDefaultDimensions = {};
    this.trackedDimensions = {};
  }

  override setDefaultDimensions(dimensions: Dimensions) {
    this.trackedDefaultDimensions = dimensions;
    super.setDefaultDimensions(dimensions);
    return this;
  }

  override clearDefaultDimensions() {
    this.trackedDefaultDimensions = {};
    super.clearDefaultDimensions();
  }

  override addDimension(name: string, value: string) {
    this.trackedDimensions[name] = value;
    super.addDimension(name, value);
    return this;
  }

  override addDimensions(dimensions: Dimensions) {
    this.trackedDimensions = {
      ...this.trackedDimensions,
      ...dimensions,
    };
    super.addDimensions(dimensions);
    return this;
  }

  override clearDimensions() {
    this.trackedDimensions = {};
    super.clearDimensions();
  }

  override singleMetric(withExistingDimenions = true) {
    const metric = super.singleMetric();
    if (withExistingDimenions) {
      metric.setDefaultDimensions({
        ...this.trackedDefaultDimensions,
        ...this.trackedDimensions,
      });
    }
    return metric;
  }

  override publishStoredMetrics() {
    super.publishStoredMetrics();
    this.trackedDimensions = {};
    return this;
  }
}

export const metrics = new Metrics({
  namespace: "amc",
});

export const metricsAPIGatewayProxyHandlerWrapper = (
  handler: APIGatewayProxyHandler,
): APIGatewayProxyHandler => {
  const wrappedHandler: APIGatewayProxyHandler = async (event, context) => {
    try {
      const res = await handler(event, context);
      metrics.captureColdStartMetric();
      metrics.publishStoredMetrics();
      return res;
    } catch (error) {
      metrics.captureColdStartMetric();
      metrics.publishStoredMetrics();
      throw error;
    }
  };
  return wrappedHandler;
};
