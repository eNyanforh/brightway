import { expect, it, vi } from "vitest";
import { authDestination } from "../auth/auth-destination";

const id = "98261ad1-0daa-4444-befd-128a8d4da04b";
const invitation = "?view=campus&campus=" + id;
it.each(["?view=campus", "?view=guardians", invitation])("restores %s after sign-in in preview", search => {
  expect(authDestination("/learning", search)).toBe("/learning" + search);
});
it("discards unsupported and ambiguous Campus return parameters", () => {
  for (const search of [null, {}, "?view=campus&campus=invalid", invitation + "&next=https://example.invalid",
    "?view=guardians&campus=" + id, invitation + "#extra", "?view=campus&view=guardians"])
    expect(authDestination("/learning", search)).toBe("/learning");
  expect(authDestination("//learning", invitation)).toBe("/explore");
});
it("keeps Campus preview links out of production login", () => {
  vi.stubEnv("PROD", true);
  try { expect(authDestination("/learning", invitation)).toBe("/learning"); }
  finally { vi.unstubAllEnvs(); }
});
