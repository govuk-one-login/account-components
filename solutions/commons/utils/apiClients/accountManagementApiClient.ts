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

    this.commonHeaders = {
      "Content-Type": "application/json",
    };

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

  async authenticate(emailAddress: string, password: string) {
    return this.logOnError("authenticate", async () => {
      try {
        const response = await this.fetch(`${this.baseUrl}/authenticate`, {
          method: "POST",
          headers: this.commonHeaders,
          body: JSON.stringify({
            email: emailAddress,
            password,
          }),
        });

        const errorsCodesMap = {
          "1001": "RequestIsMissingParameters",
          "1010": "AccountDoesNotExist",
          "1008": "InvalidLoginCredentials",
          "1084": "UserAccountBlocked",
          "1083": "UserAccountSuspended",
          "1085": "AccountInterventionsUnexpectedError",
          "1094": "ExceededIncorrectPasswordSubmissionLimit",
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

  async deleteAccount(
    adapiAccessToken: string,
    publicSubjectId: string,
    reason: string,
    rpClientId: string,
  ) {
    return this.logOnError("deleteAccount", async () => {
      try {
        const response = await this.fetch(
          `${this.baseUrl}/accounts/${publicSubjectId}`,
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

  async sendOtpChallenge(publicSubjectId: string) {
    return this.logOnError("sendOtpChallenge", async () => {
      try {
        const response = await this.fetch(
          `${this.baseUrl}/send-otp-challenge/${publicSubjectId}`,
          {
            method: "POST",
            headers: this.commonHeaders,
            body: JSON.stringify({
              mfaMethodType: "EMAIL",
            }),
          },
        );

        const errorsCodesMap = {
          "1001": "RequestIsMissingParameters",
          "1092": "BlockedForEmailVerificationCodes",
          "1093": "TooManyEmailCodesEntered",
          "1079": "InvalidPrincipalInRequest",
          "1071": "AccountManagementApiUnexpectedError",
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

  async verifyOtpChallenge(publicSubjectId: string, otp: string) {
    return this.logOnError("verifyOtpChallenge", async () => {
      try {
        const response = await this.fetch(
          `${this.baseUrl}/verify-otp-challenge/${publicSubjectId}`,
          {
            method: "POST",
            headers: this.commonHeaders,
            body: JSON.stringify({
              otp,
              mfaMethodType: "EMAIL",
            }),
          },
        );

        const errorsCodesMap = {
          "1001": "RequestIsMissingParameters",
          "1020": "InvalidOTPCode",
          "1093": "TooManyEmailCodesEntered",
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
