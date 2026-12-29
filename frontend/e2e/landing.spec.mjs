import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 401, json: { success: false } }));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("Learn. Network. Earn.");
});

test("public routes and partner paths", async ({ page, isMobile }) => {
  const main = page.getByRole("main");
  await main.getByRole("link", { name: "Join for free" }).click();
  await expect(page.getByRole("heading", { name: "Create your BrightWay account" })).toBeVisible();
  await page.goBack();
  await page
    .getByRole("navigation", { name: "Public navigation", exact: true })
    .getByRole("link", { name: "Log in" })
    .click();
  await expect(page.getByRole("heading", { name: "Log in to BrightWay" })).toBeVisible();
  await page.goBack();
  if (isMobile) {
    const menu = page.getByRole("button", { name: /navigation menu/ });
    await menu.click();
    await page
      .getByRole("navigation", { name: "Mobile public navigation" })
      .getByText("For partners")
      .click();
    await expect(menu).toHaveAttribute("aria-expanded", "false");
  } else {
    await main.getByText("For partners").click();
  }
  await expect(page.getByRole("heading", { name: "Partner with BrightWay" })).toBeInViewport();
  await main.getByText("For schools").click();
  await expect(page.getByRole("heading", { name: /Bring your entire school community together/ })).toBeVisible();
  await page.goBack();
  await main.getByText("For companies").click();
  await expect(page.getByRole("heading", { name: /Discover talent. Create opportunities/ })).toBeVisible();
});

test("opportunity categories link to the protected browser", async ({ page }) => {
  for (const [name, type] of [
    ["Scholarships", "SCHOLARSHIP"],
    ["Jobs and internships", "JOB"],
    ["Challenges", "CHALLENGE"],
  ]) {
    const link = page.getByRole("link", { name: "Browse " + name.toLowerCase() });
    if (!(await link.isVisible())) await page.locator("summary", { hasText: name }).click();
    await expect(link).toHaveAttribute("href", "/opportunities?type=" + type);
  }
  await page.getByRole("link", { name: "Browse challenges" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("responsive homepage fits the viewport", async ({ page, isMobile }, info) => {
  for (const width of isMobile ? [320, 375, 390, 430] : [768, 881, 1024, 1150, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.fonts.ready);
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    await expect
      .poll(() => page.locator(".bw-landing .art img").evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
    await info.attach("landing-" + width, {
      body: await page.screenshot({ fullPage: true }),
      contentType: "image/png",
    });
  }
});
