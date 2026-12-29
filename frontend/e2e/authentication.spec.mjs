import { test, expect } from "@playwright/test";
import { fileURLToPath } from "node:url";

const secret = "A synthetic phrase for tests";
const email = "student@example.test";
const button = (page, name) => page.getByRole("button", { name, exact: true });
const input = (page, label) => page.getByLabel(label, { exact: true });

async function fixture(page) {
  const calls = [];
  const account = {
    id: "synthetic",
    username: "student",
    person: { firstName: "Test", lastName: "Student" },
  };
  const expiresAt = new Date(Date.now() + 600000).toISOString();
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.split("/auth/")[1];
    const reply = (data) => route.fulfill({ json: { success: true, data } });
    const fail = (status, message) => route.fulfill({ status, json: { success: false, message } });
    if (!path) return reply({ items: [] });
    calls.push(path);
    switch (path) {
      case "me":
        return fail(401, "Please log in");
      case "login":
        return reply({ mfaRequired: true });
      case "mfa/verify-login":
        return reply({ account });
      case "signup-drafts":
      case "signup-email/request":
        return reply({ expiresAt });
      case "signup-email/verify":
        return reply({ verified: true });
      case "signup-drafts/photo":
        return reply({ photoAssetId: "11111111-1111-4111-8111-111111111111" });
      case "register":
        return reply({ account });
      case "password-reset/request":
        return reply({ message: "If an eligible account uses that email, a reset code will be sent." });
      case "password-reset/confirm":
        return route.request().postDataJSON().code === "123456"
          ? reply({ message: "Your password has been reset." })
          : fail(400, "Code invalid or expired.");
      default:
        return fail(404, "Unexpected endpoint");
    }
  });
  return calls;
}

async function fits(page, isMobile) {
  const current = page.viewportSize();
  for (const width of isMobile ? [320, 375, 390, 430] : [768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: current.height });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    const issues = await page.locator("main input,main select,main button,main a").evaluateAll((elements) =>
      elements
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.height < 44 || rect.width < 44 || rect.x < 0 || rect.right > window.innerWidth;
        })
        .map((el) => el.id || el.textContent),
    );
    expect(issues, "Controls at " + width + "px").toEqual([]);
  }
  await page.setViewportSize(current);
}

test("signup keeps verified details and previews the photo before upload", async ({ page, isMobile }) => {
  test.setTimeout(90000);
  const calls = await fixture(page);
  await page.goto("/register");
  await input(page, "Email").fill(email);
  await fits(page, isMobile);
  await button(page, "Continue to verification").click();
  await input(page, "Verification code").fill("123456");
  await fits(page, isMobile);
  await button(page, "Verify email and continue").click();
  await input(page, "First name").fill("Test");
  await input(page, "Last name").fill("Student");
  await input(page, "Username").fill("student");
  await input(page, "Gender").selectOption("PREFER_NOT_TO_SAY");
  await input(page, "Date of birth").fill("2000-06-15");
  await fits(page, isMobile);
  await button(page, "Continue").click();
  await input(page, "Country of residence").selectOption("LR");
  await fits(page, isMobile);
  await button(page, "Back").click();
  await expect(input(page, "First name")).toHaveValue("Test");
  await button(page, "Continue").click();
  await expect(input(page, "Country of residence")).toHaveValue("LR");
  await button(page, "Continue").click();
  await input(page, "Password").fill(secret);
  await input(page, "Confirm password").fill(secret);
  await expect(page.getByText("Passwords match.")).toBeVisible();
  await fits(page, isMobile);
  await button(page, "Continue").click();
  await input(page, "Professional profile photo").setInputFiles(
    fileURLToPath(new URL("../public/images/reference/brightway-logo.png", import.meta.url)),
  );
  await expect
    .poll(() => page.getByAltText("Selected profile photo preview").evaluate((el) => el.naturalWidth))
    .toBeGreaterThan(0);
  await fits(page, isMobile);
  expect(calls).not.toContain("signup-drafts/photo");
  await button(page, "Create account").click();
  await expect(page.getByRole("status")).toContainText("Your account is ready");
  expect(calls.filter((x) => x === "register")).toHaveLength(1);
  await expect(input(page, "Username or email")).toHaveValue(email);
});

test("recovery handles expired codes and returns through MFA to the original category", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(90000);
  await fixture(page);
  await page.goto("/opportunities?type=SCHOLARSHIP");
  await page.getByText("Forgot password?").click();
  await input(page, "Email").fill(email);
  await fits(page, isMobile);
  await button(page, "Send reset code").click();
  await expect(page.getByRole("status")).toContainText("If an eligible account");
  await input(page, "Reset code").fill("000000");
  await input(page, "New password").fill(secret);
  await input(page, "Confirm new password").fill(secret);
  await button(page, "Reset password").click();
  await expect(page.getByRole("alert")).toContainText("expired");
  await fits(page, isMobile);
  await input(page, "Reset code").fill("123456");
  await button(page, "Reset password").click();
  await expect(page.getByText("Your password has changed")).toBeVisible();
  await fits(page, isMobile);
  await page.getByText("Log in with your new password").click();
  await input(page, "Username or email").fill(email);
  await input(page, "Password").fill(secret);
  await fits(page, isMobile);
  await button(page, "Log in").click();
  await input(page, "Authenticator or backup code").fill("123456");
  await fits(page, isMobile);
  await button(page, "Verify and log in").click();
  await expect(page).toHaveURL(/\/opportunities\?type=SCHOLARSHIP$/);
});
