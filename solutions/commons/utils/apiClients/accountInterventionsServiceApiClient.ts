import assert from "node:assert";
import { JsonApiClient } from "./jsonApiClient.js";
import type { APIGatewayProxyEvent } from "aws-lambda";

import * as v from "valibot";
import { getEnvironment } from "../../../commons/utils/getEnvironment/index.js";
import {
  getCommonAuditEventProps,
  sendAuditEvent,
} from "../auditEvents/index.js";
import { createEvent } from "@govuk-one-login/event-catalogue-utils";

const AccountStateSchema = v.object({
  blocked: v.boolean(),
  suspended: v.boolean(),
  reproveIdentity: v.boolean(),
  resetPassword: v.boolean(),
});

const InterventionStatusResponseSchema = v.object({
  state: AccountStateSchema,
});

export class AccountInterventionsServiceApiClient extends JsonApiClient {
  private readonly baseUrl: string;
  private readonly commonHeaders: NonNullable<RequestInit["headers"]>;
  private readonly event: APIGatewayProxyEvent | undefined;

  /*
    Access token is optional because the real AIS API doesn't need an
    access token, but the stub AIS API requires one to determine which
    canned response to return.
  */
  constructor(accessToken?: string, event?: APIGatewayProxyEvent) {
    super("Account interventions service API", event);

    assert(
      process.env["ACCOUNT_INTERVENTIONS_SERVICE_API_URL"],
      "ACCOUNT_INTERVENTIONS_SERVICE_API_URL is not set",
    );

    this.event = event;

    this.baseUrl = process.env["ACCOUNT_INTERVENTIONS_SERVICE_API_URL"];

    this.commonHeaders = {
      "Content-Type": "application/json",
    };

    // The access token is not used by the real AIS API, only by
    // the stub version where it contains information about which scenario
    // to simulate
    if (
      ["local", "dev", "build"].includes(getEnvironment()) &&
      accessToken !== undefined
    ) {
      this.commonHeaders.Authorization = `Bearer ${accessToken}`;
    }
  }

  async getUserAisStatus(
    commonSubjectId: string,
    email: string,
    clientId: string,
  ) {
    return this.logOnError("Get user account intervention status", async () => {
      try {
        const response = await this.fetch(
          `${this.baseUrl}/ais/${commonSubjectId}`,
          {
            headers: this.commonHeaders,
          },
        );

        const errorsCodesMap = {} as const;

        const processedResponse =
          await AccountInterventionsServiceApiClient.processResponse(
            response,
            InterventionStatusResponseSchema,
            errorsCodesMap,
          );

        if (processedResponse.success) {
          const commonAuditEventProps = getCommonAuditEventProps(this.event);

          await sendAuditEvent(
            createEvent("AMC_AIS_RESPONSE_RECEIVED", {
              ...commonAuditEventProps,
              client_id: clientId,
              event_name: "AMC_AIS_RESPONSE_RECEIVED",
              extensions: processedResponse.result.state,
              user: {
                ...commonAuditEventProps.user,
                user_id: commonSubjectId,
                email,
              },
            }),
          );
        }

        return processedResponse;
      } catch (error) {
        return {
          ...AccountInterventionsServiceApiClient.unknownError,
          errorDetails: error,
        };
      }
    });
  }
}
