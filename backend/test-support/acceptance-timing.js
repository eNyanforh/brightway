import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

// Descriptive measurements on synthetic fixtures. No approved service-level target.
export async function measureReads(label, read, validate) {
  async function sample() {
    const start = performance.now();
    const result = await read();
    const elapsed = performance.now() - start;
    assert.ok(validate(result), "Unexpected response during " + label);
    return elapsed;
  }
  await sample();
  for (const concurrency of [1, 4]) {
    const times = [];
    const start = performance.now();
    for (let round = 0; round < 10; round++) {
      // Drain every read before reporting errors so cleanup cannot race sibling transactions.
      const results = await Promise.allSettled(Array.from({ length: concurrency }, sample));
      for (const result of results) {
        if (result.status === "rejected") throw result.reason;
        times.push(result.value);
      }
    }
    const duration = performance.now() - start;
    times.sort((a, b) => a - b);
    const mid = times.length / 2;
    console.log("Synthetic read timing", label, "concurrency=" + concurrency, "n=" + times.length,
      "median_ms=" + ((times[mid - 1] + times[mid]) / 2).toFixed(2),
      "p95_ms=" + times[Math.ceil(times.length * 0.95) - 1].toFixed(2),
      "max_ms=" + times.at(-1).toFixed(2), "reads_per_sec=" + (1000 * times.length / duration).toFixed(2));
  }
}
