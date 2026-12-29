import assert from "node:assert/strict";
import test from "node:test";
import { measureReads } from "../test-support/acceptance-timing.js";

test("timings validate warmup and all reads, bound concurrency and drain failed batches", async () => {
  let active = 0, peak = 0, calls = 0;
  const read = async () => {
    const id = ++calls;
    peak = Math.max(peak, ++active);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    return id;
  };
  await measureReads("fixture", read, id => id > 0);
  assert.equal(calls, 51);
  assert.equal(peak, 4);
  calls = 0;
  await assert.rejects(measureReads("fixture", read, id => id !== 12), /Unexpected response/);
  assert.equal(calls, 15);
  assert.equal(active, 0);
  await assert.rejects(measureReads("warmup", read, () => false), /during warmup/);
});
