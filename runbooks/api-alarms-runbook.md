# API Alarms Runbook

## Overview

This runbook covers the following second line production alarms for the Account Management Components (AMC) private API in the AWS account **di-account-components-prod** (494066295151):

- [ApiApiGateway5XXErrorsAlarm](#ApiApiGateway5XXErrorsAlarm)
- [ApiTokenLambdaErrorsAlarm](#ApiTokenLambdaErrorsAlarm)
- [ApiTokenLambdaLogErrorAlarm](#ApiTokenLambdaLogErrorAlarm)
- [ApiJourneyOutcomeLambdaErrorsAlarm](#ApiJourneyOutcomeLambdaErrorsAlarm)
- [ApiJourneyOutcomeLambdaLogErrorAlarm](#ApiJourneyOutcomeLambdaLogErrorAlarm)
- [ApiGenerateOTPLambdaErrorsAlarm](#ApiGenerateOTPLambdaErrorsAlarm)
- [ApiGenerateOTPLambdaLogErrorAlarm](#ApiGenerateOTPLambdaLogErrorAlarm)
- [ApiCheckOTPLambdaErrorsAlarm](#ApiCheckOTPLambdaErrorsAlarm)
- [ApiCheckOTPLambdaLogErrorAlarm](#ApiCheckOTPLambdaLogErrorAlarm)
- [ApiCheckPasswordLambdaErrorsAlarm](#ApiCheckPasswordLambdaErrorsAlarm)
- [ApiCheckPasswordLambdaLogErrorAlarm](#ApiCheckPasswordLambdaLogErrorAlarm)
- [ApiLockoutsLambdaErrorsAlarm](#ApiLockoutsLambdaErrorsAlarm)
- [ApiLockoutsLambdaLogErrorAlarm](#ApiLockoutsLambdaLogErrorAlarm)

These alarms are owned by the **Home team** in the **Accounts pod**.

Slack channel: **[#di-one-login-home-tech](https://gds.slack.com/archives/C011Y5SAY3U)**

## Context

AMC provides reusable account journeys which are initiated from either:

- An **Authentication (sign in/sign up) journey** — handed off from the Auth client
- **Account management (Home)** — handed off from the Home client

When a user finishes an AMC journey they are redirected back to the client's callback with an authorization code. The client can then:

1. Make a request to the `/token` endpoint to exchange the authorization code for a token.
2. Use the token to make a request to the `/journeyoutcome` endpoint to get details of the user's completed journey.

These endpoints form the private API and are consumed by the Auth and Home clients.

Journeys supported:

- Passkey creation during sign in
- Passkey creation in Home
- Self-serve account deletion (SSAD) during sign in

Because AMC serves multiple journeys to different clients, the specific cause of an alarm may vary. The investigation steps below are general guidance.

## Investigation

### Check the Dashboard

Check the [AMC Dynatrace dashboard](https://bhe21058.live.dynatrace.com/#dashboard;id=c73876e9-7e9b-4962-b0ca-fc81b9e1164f;applyDashboardDefaults=true). This dashboard gives a high-level overview of the number of responses and errors within AMC and can be used to spot anomalies from usual patterns.

The AMC CloudWatch dashboard can also be checked. This dashboard provides more information than the Dynatrace dashboard but requires elevated permissions to access it. To view this dashboard follow these steps:

- Raise a TEAM request for the `ApprovedServiceSupport` on the `di-account-components-prod` AWS account
- Once approved go to https://uk-digital-identity.awsapps.com/start/#/console?account_id=494066295151&destination=https%3A%2F%2Feu-west-2.console.aws.amazon.com%2Fcloudwatch%2Fhome%3Fregion%3Deu-west-2%23dashboards%2Fdashboard%2Famc-dashboard and sign in with the `ApprovedServiceSupport` role
- You should have been taken to the dashboard but some of the widgets may be showing permissions errors. To fix these errors continue with the following steps:
- Click the "Account ID" button on the far-right of the top menu and then click "Switch role" in the dropdown which appears
- In the form which appears enter the following details and then click "Switch role":
  - Account ID: `494066295151`
  - IAM role name: `runbooks/ApprovedServiceSupportRunbooksRole`
- You should have been taken back to the dashboard and all widgets should now be loading without errors

### Test the Journeys

When any of the alarms have been triggered then the following journeys may be experiencing degradation:

#### Passkey creation during sign in

The steps for testing passkey creation during sign in are available in the [Authentication team's runbook for passkey alarms](https://govukverify.atlassian.net/wiki/spaces/LO/pages/6754762776/Runbook+Handling+passkey+alarms#Set-up-a-passkey.1).

#### Passkey creation in Home

- Sign into [Home](https://home.account.gov.uk) using an account which has fewer than five passkeys
- Click "Security"
- Click "Manage your sign in details"
- Click "Set up a passkey"
- Follow the steps to add a passkey using an authenticator which does not already have passkeys on this account (e.g. if the account already has a "Chrome for Mac" passkey then use a different authenticator e.g. "iCloud Keychain")
- After adding a passkey it should appear in the list of passkeys on the "Manage your sign in details" page

#### SSAD during sign in

The steps for testing SSAD during sign in are available in the [Authentication team's runbook for SSAD alarms](https://govukverify.atlassian.net/wiki/spaces/LO/pages/7322206254/Runbook+Handling+Self+Serve+Account+Deletion+SSAD+alarms#Feature-testing).

## Severity and Escalation

These alarms may indicate a P3 incident. Out-of-hours escalation and support is not required. The Home team should be informed about the alarms by tagging `@one-login-home-developers` in Slack. Information about the investigations carried out and their findings should be included in the Slack thread. Home team developers can then help to decide whether the alarm relates to an incident or is a false positive.

## Alarm Specific Investigations (for escalations)

### ApiApiGateway5XXErrorsAlarm

**What it means:** The private API Gateway is returning more server errors (5XX) than expected.

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard for an overview of API health.
2. Check the API Lambda logs at `/aws/lambda/amc/ApiTokenLambda` and `/aws/lambda/amc/ApiJourneyOutcomeLambda` for errors occurring at the time of the alarm.
3. Check for any AWS regional service issues.
4. Check whether a recent deployment correlates with the start of errors.
5. Correlate with other AMC alarms — if Token or JourneyOutcome Lambda alarms are also firing, the root cause is likely in the Lambda itself.

### ApiTokenLambdaErrorsAlarm

**What it means:** The Token Lambda function is producing invocation errors (unhandled exceptions or timeouts).

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Token Lambda logs at `/aws/lambda/amc/ApiTokenLambda` for stack traces or timeout messages.
3. Check Lambda metrics (duration, memory usage, concurrent executions) for resource exhaustion.
4. Check downstream dependencies (e.g. DynamoDB, KMS) for availability issues.
5. Check whether a recent deployment correlates with the start of errors.

### ApiTokenLambdaLogErrorAlarm

**What it means:** The Token Lambda is logging ERROR or CRITICAL level messages at an elevated rate.

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Token Lambda logs at `/aws/lambda/amc/ApiTokenLambda` — filter for `level = "ERROR"` or `level = "CRITICAL"` to identify the specific error messages.
3. Check whether errors relate to authorization code validation, client authentication, or token signing.
4. Check downstream service health (DynamoDB, KMS).
5. Check whether a recent deployment correlates with the start of errors.

### ApiJourneyOutcomeLambdaErrorsAlarm

**What it means:** The Journey Outcome Lambda function is producing invocation errors (unhandled exceptions or timeouts).

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Journey Outcome Lambda logs at `/aws/lambda/amc/ApiJourneyOutcomeLambda` for stack traces or timeout messages.
3. Check Lambda metrics (duration, memory usage, concurrent executions) for resource exhaustion.
4. Check downstream dependencies (e.g. DynamoDB, KMS) for availability issues.
5. Check whether a recent deployment correlates with the start of errors.

### ApiJourneyOutcomeLambdaLogErrorAlarm

**What it means:** The Journey Outcome Lambda is logging ERROR or CRITICAL level messages at an elevated rate.

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Journey Outcome Lambda logs at `/aws/lambda/amc/ApiJourneyOutcomeLambda` — filter for `level = "ERROR"` or `level = "CRITICAL"` to identify the specific error messages.
3. Check whether errors relate to token validation or journey outcome retrieval.
4. Check downstream service health (DynamoDB, KMS).
5. Check whether a recent deployment correlates with the start of errors.

### ApiGenerateOTPLambdaErrorsAlarm

**What it means:** The Generate OTP Lambda function is producing invocation errors (unhandled exceptions or timeouts).

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Generate OTP Lambda logs at `/aws/lambda/amc/ApiGenerateOTPLambda` for stack traces or timeout messages.
3. Check Lambda metrics (duration, memory usage, concurrent executions) for resource exhaustion.
4. Check downstream dependencies (e.g. DynamoDB, KMS) for availability issues.
5. Check whether a recent deployment correlates with the start of errors.

### ApiGenerateOTPLambdaLogErrorAlarm

**What it means:** The Generate OTP Lambda is logging ERROR or CRITICAL level messages at an elevated rate.

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Generate OTP Lambda logs at `/aws/lambda/amc/ApiGenerateOTPLambda` — filter for `level = "ERROR"` or `level = "CRITICAL"` to identify the specific error messages.
3. Check whether errors relate to lockout or OTP retrieval.
4. Check downstream service health (DynamoDB, KMS).
5. Check whether a recent deployment correlates with the start of errors.

### ApiCheckOTPLambdaErrorsAlarm

**What it means:** The Check OTP Lambda function is producing invocation errors (unhandled exceptions or timeouts).

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Check OTP Lambda logs at `/aws/lambda/amc/ApiCheckOTPLambda` for stack traces or timeout messages.
3. Check Lambda metrics (duration, memory usage, concurrent executions) for resource exhaustion.
4. Check downstream dependencies (e.g. DynamoDB, KMS) for availability issues.
5. Check whether a recent deployment correlates with the start of errors.

### ApiCheckOTPLambdaLogErrorAlarm

**What it means:** The Check OTP Lambda is logging ERROR or CRITICAL level messages at an elevated rate.

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Check OTP Lambda logs at `/aws/lambda/amc/ApiCheckOTPLambda` — filter for `level = "ERROR"` or `level = "CRITICAL"` to identify the specific error messages.
3. Check whether errors relate to lockout, OTP or OTP checks retrieval.
4. Check downstream service health (DynamoDB, KMS).
5. Check whether a recent deployment correlates with the start of errors.

### ApiCheckPasswordLambdaErrorsAlarm

**What it means:** The Check Password Lambda function is producing invocation errors (unhandled exceptions or timeouts).

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Check Password Lambda logs at `/aws/lambda/amc/ApiCheckPasswordLambda` for stack traces or timeout messages.
3. Check Lambda metrics (duration, memory usage, concurrent executions) for resource exhaustion.
4. Check downstream dependencies (e.g. DynamoDB, KMS) for availability issues.
5. Check whether a recent deployment correlates with the start of errors.

### ApiCheckPasswordLambdaLogErrorAlarm

**What it means:** The Check Password Lambda is logging ERROR or CRITICAL level messages at an elevated rate.

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Check Password Lambda logs at `/aws/lambda/amc/ApiCheckPasswordLambda` — filter for `level = "ERROR"` or `level = "CRITICAL"` to identify the specific error messages.
3. Check whether errors relate to lockout or password checks retrieval.
4. Check downstream service health (DynamoDB, KMS).
5. Check whether a recent deployment correlates with the start of errors.

### ApiLockoutsLambdaErrorsAlarm

**What it means:** The Lockouts Lambda function is producing invocation errors (unhandled exceptions or timeouts).

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Lockouts Lambda logs at `/aws/lambda/amc/ApiLockoutsLambda` for stack traces or timeout messages.
3. Check Lambda metrics (duration, memory usage, concurrent executions) for resource exhaustion.
4. Check downstream dependencies (e.g. DynamoDB, KMS) for availability issues.
5. Check whether a recent deployment correlates with the start of errors.

### ApiLockoutsLambdaLogErrorAlarm

**What it means:** The Lockouts Lambda is logging ERROR or CRITICAL level messages at an elevated rate.

**Investigation steps:**

1. Check the `amc-dashboard` CloudWatch dashboard.
2. Check the Lockouts Lambda logs at `/aws/lambda/amc/ApiLockoutsLambda` — filter for `level = "ERROR"` or `level = "CRITICAL"` to identify the specific error messages.
3. Check whether errors relate to lockout retrieval.
4. Check downstream service health (DynamoDB, KMS).
5. Check whether a recent deployment correlates with the start of errors.
