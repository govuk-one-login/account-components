export class ExpectedError extends Error {
  code: `EXPECTED_ERROR_${string}`;
  statusCode?: number;

  constructor(
    message: string,
    code: `EXPECTED_ERROR_${string}`,
    statusCode?: number,
  ) {
    super(message);
    this.name = "ExpectedError";
    this.code = code;
    if (statusCode !== undefined) this.statusCode = statusCode;
  }
}
