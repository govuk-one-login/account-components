import { describe, expect, it } from "vitest";
import { ExpectedError } from "./index.js";

describe("expectedError", () => {
  it("is an instance of Error", () => {
    expect(new ExpectedError("msg", "EXPECTED_ERROR_FOO")).toBeInstanceOf(
      Error,
    );
  });

  it("sets name to ExpectedError", () => {
    expect(new ExpectedError("msg", "EXPECTED_ERROR_FOO").name).toBe(
      "ExpectedError",
    );
  });

  it("sets message", () => {
    expect(
      new ExpectedError("something went wrong", "EXPECTED_ERROR_FOO").message,
    ).toBe("something went wrong");
  });

  it("sets code", () => {
    expect(new ExpectedError("msg", "EXPECTED_ERROR_FOO").code).toBe(
      "EXPECTED_ERROR_FOO",
    );
  });

  it("sets statusCode when provided", () => {
    expect(new ExpectedError("msg", "EXPECTED_ERROR_FOO", 403).statusCode).toBe(
      403,
    );
  });

  it("does not set statusCode when not provided", () => {
    expect("statusCode" in new ExpectedError("msg", "EXPECTED_ERROR_FOO")).toBe(
      false,
    );
  });
});
