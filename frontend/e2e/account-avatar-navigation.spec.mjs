import { expect, test } from "@playwright/test";
import { backgroundMessaging } from "./support/background-messaging.mjs";

const origin = "http://127.0.0.1:4187";
const organizationId = "11111111-1111-4111-8111-111111111111";
const account = {
  id: "member",
  username: "synthetic",
  person: { firstName: "Synthetic", lastName: "Member" },
};

async function fixture(page) {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const reply = data => route.fulfill({ json: { success: true, data } });
    // The shared background stub intentionally provides empty context lists.
    // This journey supplies authorized memberships and enrollments instead.
    const background = url.pathname === "/api/v1/my-workspace"
      ? null : backgroundMessaging(route);
    if (background) return background;
    switch (url.pathname) {
      case "/api/v1/auth/me": return reply({ account });
      case "/api/v1/work/access": return reply({ hasWork: true });
      case "/api/v1/profile/me": return reply({ profile: { version: 1, photo: null, location: {}, skills: [], interests: [] } });
      case "/api/v1/my-workspace":
        return reply({ items: [{ id: organizationId, name: "Community Lab" }] });
      case "/api/v1/explore/posts":
      case "/api/v1/opportunities":
      case "/api/v1/learning/discover": return reply({ items: [], nextCursor: null });
      default: return reply({ items: [], nextCursor: null });
    }
  });
  return errors;
}

test("Adjacent avatar shortcuts switch personal and organization accounts", async ({ page, isMobile }) => {
  await fixture(page);
  await page.goto("/explore");
  if (isMobile) await page.getByRole("button", {name:"Open account menu"}).click();
  const shortcuts = page.getByRole("navigation", { name: "Account shortcuts" });
  const personal = shortcuts.getByRole("link", { name: "Open personal account" });
  const organization = shortcuts.getByRole("link", { name: "Open Community Lab organization workspace" });
  await expect(organization).toBeVisible();
  await expect(personal).toHaveAttribute("aria-current", "true");
  await expect(personal).toHaveAttribute("href", "/explore");
  await expect(organization).toHaveAttribute("href", `/organization-workspace/${organizationId}`);
  const first = await personal.boundingBox();
  const second = await organization.boundingBox();
  expect(first).toBeTruthy();
  expect(second).toBeTruthy();
  expect(second.x).toBeGreaterThan(first.x);
  expect(second.x).toBeGreaterThanOrEqual(first.x + first.width);
  await organization.click();
  await expect(page).toHaveURL(new RegExp(`/organization-workspace/${organizationId}$`));
  if (isMobile) await page.getByRole("button", {name:"Open account menu"}).click();
  await expect(shortcuts.getByRole("link", { name: "Open Community Lab organization workspace" })).toHaveAttribute("aria-current", "true");
  await shortcuts.getByRole("link", { name: "Open personal account" }).click();
  await expect(page).toHaveURL(/\/explore$/);
});
