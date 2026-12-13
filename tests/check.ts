import { fft, Track, estimate, Timeline, search } from "../src/dsp";
import assert from "node:assert/strict";
import os from "node:os";
import { mkdirSync, writeFileSync } from "node:fs";
const start = performance.now(),
  cpu = process.cpuUsage();
assert.equal(fft(Float64Array.of(1, 0, 0, 0))[2], 1);
// Compare every magnitude against a direct DFT, reusing the same scratch
// arrays on a second input to catch imaginary-channel contamination.
const imaginary = new Float64Array(256),
  half = new Float64Array(128);
for (const tone of [7.2, 37.8]) {
  const x = Float64Array.from({ length: 256 }, (_, i) =>
    Math.sin((2 * Math.PI * tone * i) / 256),
  );
  fft(x.slice(), imaginary, half);
  for (let k = 0; k < 128; k++) {
    let real = 0,
      im = 0;
    for (let i = 0; i < 256; i++) {
      const theta = (2 * Math.PI * k * i) / 256;
      real += x[i] * Math.cos(theta);
      im -= x[i] * Math.sin(theta);
    }
    assert(Math.abs(Math.hypot(real, im) - half[k]) < 1e-9);
  }
}
const clock = new Timeline();
assert(!clock.update(0, 10).stable);
for (let i = 1; i < 10; i++) assert(clock.update(i, i + 10).stable);
assert.equal(clock.update(10, 20).drift, 1);
assert(!clock.update(11, -100).stable);
function noise(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) | 0) / 2147483648;
}
function signal(n: number) {
  return (
    noise(n) * (0.55 + 0.45 * noise(Math.floor(n / 410))) +
    0.4 * Math.sin(n * (0.1 + 0.8 * noise(Math.floor(n / 930))))
  );
}
function track(offset: number, len: number, interference = 0, seed = 0) {
  const a = new Track();
  for (let i = 0; i < len; i++)
    a.add(
      i,
      Float32Array.from({ length: 120 }, (_, j) => {
        const n = i * 120 + j;
        return (
          0.25 * signal(n + offset * 6) +
          interference *
            0.25 *
            noise(n + seed + (process.env.COMPETING ? 0 : 10000000))
        );
      }),
    );
  return a;
}
const results = [];
for (const level of [0, 0.5, 1, 2]) {
  const err: number[] = [],
    costs: number[] = [];
  let misses = 0,
    wrong = 0;
  for (const lag of [
    -180000, -60345, -3210, -199, -10, 0, 7, 118, 543, 1234, 8754, 180000,
  ]) {
    const len = 180 + Math.ceil(Math.abs(lag) / 20);
    const a = track(0, len),
      b = track(lag, len, level, lag + 500000);
    const t = performance.now(),
      m = estimate(a, b);
    costs.push(performance.now() - t);
    if (!m?.valid) {
      misses++;
      console.log("reject", level, lag, m?.score, m?.peak);
      continue;
    }
    const error = Math.abs(m.ms - lag);
    if (error > 20) wrong++;
    err.push(error);
  }
  err.sort((a, b) => a - b);
  const q = (p: number) => err[Math.ceil(err.length * p) - 1] ?? null;
  const row = {
    level,
    total: 12,
    accepted: err.length,
    misses,
    wrong,
    mean: err.length ? err.reduce((a, b) => a + b, 0) / err.length : null,
    median: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    maxComputeMs: Math.max(...costs),
  };
  results.push(row);
  console.log(row);
  if (!level) assert.equal(misses + wrong, 0);
}
for (const fn of [
  (n: number) => 0,
  (n: number) => Math.sin(n * 0.1),
  (n: number) => noise(n % 1200),
  (n: number) => noise(n),
]) {
  const a = new Track(),
    b = new Track();
  for (let i = 0; i < 450; i++) {
    a.add(
      i,
      Float32Array.from({ length: 120 }, (_, j) => fn(i * 120 + j)),
    );
    b.add(
      i,
      Float32Array.from({ length: 120 }, (_, j) => fn(i * 120 + j + 240000)),
    );
  }
  assert(!estimate(a, b)?.valid);
}
const frames = (lag: number) =>
  new Map(
    Array.from(
      { length: 200 },
      (_, t) =>
        [
          t,
          Float32Array.from(
            { length: 64 },
            (_, j) => Math.sign(noise((t + lag) * 64 + j)) / 8,
          ),
        ] as const,
    ),
  );
assert.equal(search(frames(0), frames(8), 199, 100, 25)?.lag, 8);
assert(!search(frames(0), frames(500), 199, 100, 25)?.valid);
mkdirSync("artifacts/results", { recursive: true });
writeFileSync(
  process.env.COMPETING
    ? "artifacts/results/competing.json"
    : "artifacts/results/benchmark.json",
  JSON.stringify(
    {
      cpu: os.cpus()[0].model,
      node: process.version,
      platform: os.platform(),
      elapsedMs: performance.now() - start,
      cpuUs: process.cpuUsage(cpu),
      maxRSSKiB: process.resourceUsage().maxRSS,
      results,
    },
    null,
    2,
  ),
);
