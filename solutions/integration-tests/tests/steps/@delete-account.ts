import { expect } from "@playwright/test";
import { bdd } from "./fixtures.js";
import assert from "node:assert";
import { notificationSent } from "../../utils/notificationSent.js";
import * as v from "valibot";

const { Given, Then } = bdd;

Given("I enter an incorrect verification code", async ({ page }) => {
  await page.getByLabel("Enter the 6 digit code").fill("654321");
});

Given("I enter the correct verification code", async ({ page }) => {
  await page.getByLabel("Enter the 6 digit code").fill("123456");
});

Given("I enter an email code which is too short", async ({ page }) => {
  await page.getByLabel("Enter the 6 digit code").fill("12345");
});

Given("I enter an email code which is not all digits", async ({ page }) => {
  await page.getByLabel("Enter the 6 digit code").fill("12345X");
});

Given("I enter an email code which is too long", async ({ page }) => {
  await page.getByLabel("Enter the 6 digit code").fill("1234567");
});

Given("I enter my password", async ({ page }) => {
  await page.getByLabel("Enter your password").fill("pa55w0rd!");
});

Given("I enter an incorrect password", async ({ page }) => {
  await page.getByLabel("Enter your password").fill("wr0ngpa55w0rd!");
});

Then("the page contains my email address", async ({ page, scenarioData }) => {
  assert.ok(scenarioData.uniqueUser);
  await expect(page.getByText(scenarioData.uniqueUser.email)).toBeVisible();
});

Given(
  'I click the "Delete your GOV.UK One Login" button',
  async ({ page, scenarioData }) => {
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === "POST"),
      page
        .getByRole("button", {
          name: "Delete your GOV.UK One Login",
          exact: true,
        })
        .click(),
    ]);
    scenarioData["responseStatus"] = response.status();
  },
);

Then(
  "the response status code should be {int}",
  ({ scenarioData }, statusCode: number) => {
    expect(scenarioData["responseStatus"]).toBe(statusCode);
  },
);

Then("I receive an email containing an OTP", async ({ scenarioData }) => {
  assert.ok(scenarioData.uniqueUser, "scenarioData.uniqueUser is not set");

  const otp = "192837";

  expect(
    await notificationSent({
      emailAddress: scenarioData.uniqueUser.email,
      sqsMessageParams: {
        notificationType: "CONFIRM_YOUR_EMAIL",
        otherProperties: {
          otp: v.literal(otp),
        },
      },
      notifyRequestParams: {
        templateId: "734eae9d-c131-4086-9ad6-c8e47f7579bf",
        personalisation: {
          otp,
        },
      },
    }),
  ).toBe(true);
});
