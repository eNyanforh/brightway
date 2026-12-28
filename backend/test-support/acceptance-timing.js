import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

// Descriptive smoke measurements only. No service-level target has been approved.
export async function measureReads(label, read, validate) {
  const times = [];
  for (let index = 0; index < 11; index++) {
    const start = performance.now();
    const result = await read();
    const elapsed = performance.now() - start;
    assert.ok(validate(result), "Unexpected response during " + label);
    if (index) times.push(elapsed);
  }
  times.sort((a, b) => a - b);
  console.log("Synthetic read timing", label, "n=10 median_ms=" + ((times[4] + times[5]) / 2).toFixed(2),
    "max_ms=" + times.at(-1).toFixed(2));
}
