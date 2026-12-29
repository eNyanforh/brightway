import { test, expect } from "@playwright/test";

import { backgroundMessaging } from "./support/background-messaging.mjs";

const account = {
  id: "representative",
  username: "tester",
  person: { firstName: "Test", lastName: "Representative" },
};
async function fixture(page, signedIn = false) {
  const writes = [];
  await page.route("**/api/v1/**", async (route) => {
    const background = backgroundMessaging(route);
    if (background) return background;
    const path = new URL(route.request().url()).pathname;
    const reply = (data) => route.fulfill({ json: { success: true, data } });
    if (path.endsWith("/auth/me"))
      return signedIn ? reply({ account }) : route.fulfill({ status: 401, json: { success: false } });
    if (path.endsWith("/auth/login")) return reply({ account });
    if (route.request().method() !== "GET") writes.push(path);
    return reply({ items: [] });
  });
  return writes;
}

for (const [url, label, hash] of [
  ["/?audience=schools", "For Schools", "#how-it-works"],
  ["/partners", "For Companies", "#partner-next"],
]) {
  test(label + " responsive navigation and guest onboarding", async ({ page, isMobile }) => {
    test.setTimeout(60000);
    const writes = await fixture(page);
    await page.goto(url);
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
    await expect.poll(() => main.locator("img").evaluate((i) => i.naturalWidth)).toBeGreaterThan(0);
    const viewport = page.viewportSize();
    for (const width of isMobile ? [320, 375, 390, 430] : [768, 1024, 1081, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const broken = await page.evaluate(() => {
        const failures = [];
        if (document.documentElement.scrollWidth > innerWidth) failures.push("page");
        for (const el of document.querySelectorAll(
          "header a, header button, main a, main summary,footer a,h1,main img",
        )) {
          const r = el.getBoundingClientRect();
          if (!r.width) continue;
          if (
            r.left < 0 ||
            r.right > innerWidth + 0.5 ||
            r.width < 44 ||
            (r.height < 44 && el.tagName !== "H1")
          )
            failures.push(el.textContent || el.tagName);
        }
        return failures;
      });
      expect(broken, String(width)).toEqual([]);
    }
    await page.setViewportSize(viewport);
    const header = page.getByRole("banner");
    if (isMobile) {
      await header.getByRole("button").click();
      await page.keyboard.press("Escape");
      await expect(header.getByRole("button")).toBeFocused();
      await header.getByRole("button").click();
    }
    await expect(header.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    if (isMobile) await header.getByRole("button").click();
    await main.locator("summary").last().focus();
    await page.keyboard.press("Enter");
    await expect(main.locator("details").last()).toHaveAttribute("open", "");
    await main.getByText("Get started", { exact: true }).click();
    await expect(page).toHaveURL(url + hash);
    await expect(main.getByText("How to get started")).toBeInViewport();
    await main.getByText("Create a personal account").click();
    await expect(page.getByRole("heading", { name: "Create your BrightWay account" })).toBeVisible();
    await page.goBack();
    await main.getByText("Log in to continue").click();
    await page.getByLabel("Username or email").fill("tester");
    await page.getByLabel("Password", { exact: true }).fill("synthetic test password");
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    await expect(page).toHaveURL("/organizations/new");
    await expect(page.getByLabel("Organization name")).toBeVisible();
    expect(writes).toEqual([]);
  });
}

test("authorized session sees workspace paths without submitting a request", async ({ page }) => {
  const writes = await fixture(page, true);
  for (const url of ["/partners#partnerships", "/?audience=schools&source=community#school-vision"]) {
    await page.goto(url);
    const main = page.getByRole("main");
    await expect(
      main
        .locator("section")
        .filter({ hasText: "How to get started" })
        .getByText("Create an organization", { exact: true })
        .first(),
    ).toHaveAttribute("href", "/organizations/new");
    await expect(main.getByRole("link", { name: "My Workspace" }).first()).toHaveAttribute("href", "/work");
    await expect(main.locator("a[href*='/campus/']")).toHaveCount(0);
  }
  expect(writes).toEqual([]);
});
