import assert from "node:assert";
import { JsonApiClient } from "./jsonApiClient.js";
import type { APIGatewayProxyEvent } from "aws-lambda";
import { getEnvironment } from "../../../commons/utils/getEnvironment/index.js";

export class AccountManagementApiClient extends JsonApiClient {
  private readonly baseUrl: string;
  private readonly commonHeaders: NonNullable<RequestInit["headers"]>;

  constructor(accessToken?: string, event?: APIGatewayProxyEvent) {
    super("Account management API", event);

    assert(
      process.env["ACCOUNT_MANAGEMENT_API_URL"],
      "ACCOUNT_MANAGEMENT_API_URL is not set",
    );

    this.baseUrl = process.env["ACCOUNT_MANAGEMENT_API_URL"];

    this.commonHeaders = {};

    // The access token is not used by the real account management API, only by
    // the stub version where it contains information about which scenario
    // to simulate
    if (
      ["local", "dev", "build"].includes(getEnvironment()) &&
      accessToken !== undefined
    ) {
      this.commonHeaders.Authorization = `Bearer ${accessToken}`;
    }
  }

  async deleteAccount(
    adapiAccessToken: string,
    publicSubjectId: string,
    reason: string,
    rpClientId: string,
  ) {
    return this.logOnError("deleteAccount", async () => {
      try {
        const response = await this.fetch(
          `${this.baseUrl}/v1/accounts/${publicSubjectId}`,
          {
            method: "DELETE",
            headers: Object.assign({}, this.commonHeaders, {
              "X-ADAPI-AccessToken": adapiAccessToken,
              "Content-Type": "application/json",
            }),
            body: JSON.stringify({
              reason,
              clientId: rpClientId,
            }),
          },
        );

        const errorsCodesMap = {
          "1001": "RequestIsMissingParameters",
          "4010": "UnauthorizedRequest",
          "1056": "UserNotFoundOrNoMatch",
          "5000": "InternalServerError",
        } as const;

        return await AccountManagementApiClient.processResponse(
          response,
          AccountManagementApiClient.undefinedSchema,
          errorsCodesMap,
        );
      } catch (error) {
        return {
          ...AccountManagementApiClient.unknownError,
          errorDetails: error,
        };
      }
    });
  }
}
