import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { campusPreviewIds } from "../src/modules/campus/availability-preview.js";

const org = randomUUID();
const config = { VIRTUAL_CAMPUS_PREVIEW_ENABLED: "true", VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS: org };

test("preview fails closed outside explicit local opt-in", () => {
  for (const env of ["production", undefined, "staging"]) assert.equal(campusPreviewIds(env, config).size, 0);
  for (const value of [true, "TRUE", "false", undefined])
    assert.equal(campusPreviewIds("test", { ...config, VIRTUAL_CAMPUS_PREVIEW_ENABLED: value }).size, 0);
});

test("reject entire malformed allowlist and exclude unrelated organizations", () => {
  for (const value of [undefined, "", org + ",", org + ",invalid", "*"])
    assert.equal(campusPreviewIds("test", { ...config, VIRTUAL_CAMPUS_PREVIEW_ORGANIZATION_IDS: value }).size, 0);
  const ids = campusPreviewIds("development", config);
  assert.ok(ids.has(org));
  assert.ok(!ids.has(randomUUID()));
});
