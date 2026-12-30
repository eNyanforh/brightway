import { test, expect } from "@playwright/test";
import { backgroundMessaging } from "./support/background-messaging.mjs";

test("member shell reflows without duplicate controls or covered actions", async ({ page, isMobile }) => {
  test.setTimeout(60000);
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const reply = (data) => route.fulfill({ json: { success: true, data } });
    if (path.endsWith("/my-workspace")) return reply({ items: [{ id: "demo", name: "Community Lab" }] });
    const background = backgroundMessaging(route);
    if (background) return background;
    if (path.endsWith("/auth/me"))
      return reply({
        account: { id: "member", username: "sample", person: { firstName: "Sample", lastName: "User" } },
      });
    if (path.endsWith("/profile/me"))
      return reply({ profile: { version: 1, location: {}, skills: [], interests: [] } });
    if (path.endsWith("/work/access")) return reply({ hasWork: true });
    return reply({ items: [], nextCursor: null });
  });
  await page.goto("/explore");
  const header = page.getByRole("banner");
  await expect(header.locator("a[href='/work']")).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(page.getByText("Skip to content")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  const input = header.getByRole("searchbox");
  await input.fill("example");
  await expect(header.getByRole("region", { name: "Search suggestions" })).toBeVisible();
  await input.press("Escape");
  await expect(header.getByRole("region", { name: "Search suggestions" })).toHaveCount(0);
  await expect(input).toHaveValue("example");
  const widths = isMobile
    ? [320, 369, 370, 371, 375, 390, 429, 430, 431, 640, 699, 700]
    : [
        701, 753, 754, 755, 768, 844, 979, 980, 981, 1024, 1149, 1150, 1151, 1239, 1240, 1241, 1280, 1440, 1599, 1600, 1601,
        1920,
      ];
  for (const width of widths) {
    await page.setViewportSize({
      width,
      height: width === 320 ? 225 : width === 640 || width === 844 ? 390 : 900,
    });
    await expect(input).toHaveAttribute("placeholder", width <= 754 ? "Search" : "Search BrightWay");
    const issues = await page.evaluate(() => {
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth) problems.push("overflow");
      const buttons = [
        ...document.querySelectorAll(
          "header.bw-design-header a,header.bw-design-header button,header.bw-design-header input,.bw-member-tabs a",
        ),
      ].filter((el) => el.clientWidth && getComputedStyle(el).clipPath === "none");
      const rects = buttons.map((el) => el.getBoundingClientRect());
      for (const [i, r] of rects.entries()) {
        const label = buttons[i].outerHTML.slice(0, 90);
        if (r.width < 44 || r.height < 44 || r.x < 0 || r.right > innerWidth + 1) problems.push(label);
        if (
          rects
            .slice(i + 1)
            .some(
              (s) =>
                Math.min(s.right, r.right) - Math.max(s.left, r.left) > 1 &&
                Math.min(s.bottom, r.bottom) - Math.max(s.top, r.top) > 1,
            )
        )
          problems.push("overlap " + label);
      }
      return problems;
    });
    expect(issues, String(width)).toEqual([]);
    await expect(header.getByRole("link", { name: "Notifications" })).toBeVisible();
    await expect(page.locator('a[href="/explore"][aria-current="page"]:visible')).toHaveCount(1);
  }
  await header.getByRole("button", { name: "Clear search" }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
});
