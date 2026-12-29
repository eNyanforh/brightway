import { expect } from "@playwright/test";

// Master §32. Check rendered colors, including CSS variable overrides.
export async function checkPalette(container) {
  for (const [selector, start, end] of [
    [".bw-rail-opportunity-job", "161, 196, 253", "191, 219, 254"],
    [".bw-rail-opportunity-scholarship", "242, 234, 254", "215, 186, 246"],
    [".bw-rail-opportunity-event", "204, 251, 241", "110, 231, 183"],
    [".bw-rail-challenge-card:not(.bw-rail-opportunity-card)", "255, 220, 196", "253, 164, 164"],
  ]) {
    const card = container.locator(selector);
    await expect(card).toHaveCount(1);
    const gradient = await card.evaluate(node => getComputedStyle(node).backgroundImage);
    expect(gradient).toContain("linear-gradient");
    expect(gradient).toContain("rgb(" + start + ")");
    expect(gradient).toContain("rgb(" + end + ")");
  }
}
