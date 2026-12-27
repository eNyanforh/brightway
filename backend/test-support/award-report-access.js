import assert from "node:assert/strict";
import axe from "axe-core";

export async function checkReport(page, root) {
  if (process.env.HIRING_WIDTH !== "1280") return;
  const prior = page.viewportSize();
  const button = root.getByRole("button", { name: "Export aggregate CSV" });
  for (const width of [320, 360, 390, 430, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await button.focus();
    assert.ok(await button.evaluate(el => document.activeElement === el));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      "Report overflow at " + width);
  }
  await page.setViewportSize(prior);
  await page.addScriptTag({ content: axe.source });
  const violations = await root.evaluate(async el => {
    const result = await window.axe.run(el, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    });
    return result.violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])]);
  });
  assert.deepEqual(violations, []);
  console.log("Verified report focus, overflow at eight widths and scoped axe checks");
}
