import { describe, it, expect, vi, beforeEach } from "vitest";
import { Metrics as PowertoolsMetrics } from "@aws-lambda-powertools/metrics";
import type { APIGatewayProxyEvent, Context } from "aws-lambda";
import { metricsAPIGatewayProxyHandlerWrapper, metrics } from "./index.js";

describe("metrics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("setDefaultDimensions propagates to super and tracks dimensions", () => {
    const superSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "setDefaultDimensions",
    );
    const superSingleMetricSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "singleMetric",
    );
    const fakeMetric = {
      setDefaultDimensions: vi.fn(),
    };
    superSingleMetricSpy.mockReturnValue(fakeMetric as never);

    metrics.setDefaultDimensions({ env: "test" });

    expect(superSpy).toHaveBeenCalledWith({ env: "test" });

    metrics.singleMetric(true);

    expect(fakeMetric.setDefaultDimensions).toHaveBeenCalledWith({
      env: "test",
    });
  });

  it("clearDefaultDimensions resets tracked default dimensions", () => {
    const superSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "clearDefaultDimensions",
    );
    const superSingleMetricSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "singleMetric",
    );
    const fakeMetric = {
      setDefaultDimensions: vi.fn(),
    };
    superSingleMetricSpy.mockReturnValue(fakeMetric as never);

    metrics.setDefaultDimensions({ env: "test" });
    metrics.clearDefaultDimensions();

    expect(superSpy).toHaveBeenCalledWith();

    metrics.singleMetric(true);

    expect(fakeMetric.setDefaultDimensions).toHaveBeenCalledWith({});
  });

  it("addDimension propagates to super and tracks dimension", () => {
    const superSpy = vi.spyOn(PowertoolsMetrics.prototype, "addDimension");
    const superSingleMetricSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "singleMetric",
    );
    const fakeMetric = {
      setDefaultDimensions: vi.fn(),
    };
    superSingleMetricSpy.mockReturnValue(fakeMetric as never);

    metrics.addDimension("service", "auth");

    expect(superSpy).toHaveBeenCalledWith("service", "auth");

    metrics.singleMetric(true);

    expect(fakeMetric.setDefaultDimensions).toHaveBeenCalledWith({
      service: "auth",
    });
  });

  it("addDimensions merges into tracked dimensions and propagates to super", () => {
    const superSpy = vi.spyOn(PowertoolsMetrics.prototype, "addDimensions");
    const superSingleMetricSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "singleMetric",
    );
    const fakeMetric = {
      setDefaultDimensions: vi.fn(),
    };
    superSingleMetricSpy.mockReturnValue(fakeMetric as never);

    metrics.addDimension("service", "auth");
    metrics.addDimensions({ region: "eu-west-2", stage: "prod" });

    expect(superSpy).toHaveBeenCalledWith({
      region: "eu-west-2",
      stage: "prod",
    });

    metrics.singleMetric(true);

    expect(fakeMetric.setDefaultDimensions).toHaveBeenCalledWith({
      service: "auth",
      region: "eu-west-2",
      stage: "prod",
    });
  });

  it("clearDimensions resets tracked dimensions and propagates to super", () => {
    const superSpy = vi.spyOn(PowertoolsMetrics.prototype, "clearDimensions");
    const superSingleMetricSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "singleMetric",
    );
    const fakeMetric = {
      setDefaultDimensions: vi.fn(),
    };
    superSingleMetricSpy.mockReturnValue(fakeMetric as never);

    metrics.addDimension("service", "auth");
    metrics.clearDimensions();

    expect(superSpy).toHaveBeenCalledWith();

    metrics.singleMetric(true);

    expect(fakeMetric.setDefaultDimensions).toHaveBeenCalledWith({});
  });

  it("singleMetric with withExistingDimensions=true applies tracked dimensions", () => {
    const superSingleMetricSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "singleMetric",
    );
    const fakeMetric = {
      setDefaultDimensions: vi.fn(),
    };
    superSingleMetricSpy.mockReturnValue(fakeMetric as never);
    metrics.setDefaultDimensions({ env: "test" });
    metrics.addDimension("service", "auth");
    metrics.singleMetric(true);

    expect(fakeMetric.setDefaultDimensions).toHaveBeenCalledWith({
      env: "test",
      service: "auth",
    });
  });

  it("singleMetric with withExistingDimensions=false skips tracked dimensions", () => {
    const superSingleMetricSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "singleMetric",
    );
    const fakeMetric = {
      setDefaultDimensions: vi.fn(),
    };
    superSingleMetricSpy.mockReturnValue(fakeMetric as never);
    metrics.setDefaultDimensions({ env: "test" });
    metrics.addDimension("service", "auth");
    metrics.singleMetric(false);

    expect(fakeMetric.setDefaultDimensions).not.toHaveBeenCalled();
  });

  it("publishStoredMetrics resets tracked dimensions after publishing", () => {
    const superPublishSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "publishStoredMetrics",
    );
    const superSingleMetricSpy = vi.spyOn(
      PowertoolsMetrics.prototype,
      "singleMetric",
    );
    const fakeMetric = {
      setDefaultDimensions: vi.fn(),
    };
    superSingleMetricSpy.mockReturnValue(fakeMetric as never);
    metrics.addDimension("service", "auth");
    metrics.publishStoredMetrics();

    expect(superPublishSpy).toHaveBeenCalledWith();

    metrics.singleMetric(true);

    expect(fakeMetric.setDefaultDimensions).toHaveBeenCalledWith(
      expect.not.objectContaining({ service: "auth" }),
    );
  });
});

describe("metricsAPIGatewayProxyHandlerWrapper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls handler and flushes metrics", async () => {
    const mockHandler = vi.fn().mockResolvedValue({
      statusCode: 200,
      body: "success",
    });
    const publishSpy = vi.spyOn(metrics, "publishStoredMetrics");
    const coldStartSpy = vi.spyOn(metrics, "captureColdStartMetric");

    const wrappedHandler = metricsAPIGatewayProxyHandlerWrapper(mockHandler);

    const mockEvent = {
      httpMethod: "GET",
      path: "/test-path",
    } as APIGatewayProxyEvent;
    const mockContext = {} as Context;

    const result = await wrappedHandler(mockEvent, mockContext);

    expect(mockHandler).toHaveBeenCalledWith(mockEvent, mockContext);
    expect(coldStartSpy).toHaveBeenCalledTimes(1);
    expect(publishSpy).toHaveBeenCalledTimes(1);
    expect(result).toStrictEqual({ statusCode: 200, body: "success" });
  });

  it("flushes metrics and re-throws when handler throws", async () => {
    const mockHandler = vi.fn().mockRejectedValue(new Error("handler error"));
    const publishSpy = vi.spyOn(metrics, "publishStoredMetrics");
    const coldStartSpy = vi.spyOn(metrics, "captureColdStartMetric");

    const wrappedHandler = metricsAPIGatewayProxyHandlerWrapper(mockHandler);

    const mockEvent = {
      httpMethod: "POST",
      path: "/error-path",
    } as APIGatewayProxyEvent;
    const mockContext = {} as Context;

    await expect(wrappedHandler(mockEvent, mockContext)).rejects.toThrow(
      "handler error",
    );

    expect(mockHandler).toHaveBeenCalledWith(mockEvent, mockContext);
    expect(coldStartSpy).toHaveBeenCalledTimes(1);
    expect(publishSpy).toHaveBeenCalledTimes(1);
  });
});
