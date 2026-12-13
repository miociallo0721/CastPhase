import assert from "node:assert/strict";
import { Continuity } from "../src/continuity";
import { Focus } from "../src/focus";
import { budget } from "../src/video";
const line = new Continuity();
assert(line.accept(1000, 1950, false));
assert(!line.accept(2000, undefined, false));
assert.equal(line.value, 1950);
for (let i = 0; i < 3; i++) assert(!line.accept(3000 + i * 1000, -1000, false));
assert(line.accept(6000, 1950, false));
assert.equal(line.value, 1950);
for (let i = 0; i < 4; i++) line.accept(7000 + i * 1000, -1200, false);
assert.equal(line.value, -1200);
for (let i = 0; i < 24; i++)
  line.accept(12000 + i * 1000, -1200 + i * 2, false);
assert.equal(line.drift, 2);
assert(Math.abs(line.value + 1154) < 4);
import { sessionHealth } from "../src/health";
function condition(
  reading: typeof state & { ms?: number },
  now: number,
  picture = 0,
) {
  const r = {
    id: 1,
    t: 0,
    confirmedAt: 0,
    auto: true,
    trim: 0,
    startedAt: 0,
    signed: 0,
    applied: 0,
    target: 0,
    available: 0,
  };
  return sessionHealth([r, { ...r, ...reading, id: 2 }], {
    now,
    ref: 1,
    picture,
    running: true,
    correcting: false,
    verifying: false,
    attention: false,
    loading: false,
    clock: 0,
    videoOnly: false,
  }).health;
}
const state = { stable: false, confirmedAt: 1000, auto: true };
assert.equal(condition(state, 2000), "holding");
assert.equal(condition(state, 62000), "attention");
assert.equal(condition({ ...state, auto: false }, 3000), "manual");
assert.equal(
  condition({ ...state, stable: true, ms: -200 }, 3000),
  "attention",
);
assert.equal(
  condition({ ...state, stable: true, ms: -200 }, 3000, 200),
  "locked",
);
assert(budget(3840, 2160, 60, 5000).allowed);
assert(!budget(3840, 2160, 60, 180000).allowed);
assert(budget(1920, 1080, 60, 30000).limit > budget(1920, 1080, 60, 500).limit);
const focus = new Focus(),
  l = Float32Array.from(
    { length: 48000 },
    (_, i) => 0.5 * Math.sin(i * 0.1) + 0.08 * Math.sin(i * 0.35),
  ),
  r = l.map((x, i) => x - 0.16 * Math.sin(i * 0.35));
const dry = l.slice();
focus.process(l, r);
assert.deepEqual(l, dry);
focus.set(1, 0.1);
focus.process(l, r);
const side = Math.max(
  ...l.slice(24000).map((v, i) => Math.abs(v - r[i + 24000])),
);
assert(side < 0.017);
assert(Math.max(...l) > 0.3);
console.log(
  "Continuity, output filter and budgets passed. Peak L-R at 10% bed",
  side,
);
import { consensus, locateBed } from "../src/consensus";
import { Track, estimate } from "../src/dsp";
const a = new Track(),
  b = new Track(),
  other = new Track();
let seed = 12;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647 - 0.5;
}
for (let i = 0; i < 220; i++) {
  const pcm = Float32Array.from({ length: 120 }, () => rand());
  a.add(i, pcm);
  b.add(
    i + 14,
    pcm.map((v, j) => pcm[(j + (i % 5)) % 120]),
  );
  other.add(i, pcm.map(rand));
}
const m = consensus(a, b, estimate(a, b));
assert(m && Math.abs(m.ms + 280) < 1);
assert(!consensus(a, other, estimate(a, b)));
console.log("Local timing votes", m.shortWindows, m.ms);
// A misleading volume-envelope candidate cannot authorize playback alone.
const misleading = { ...m, lag: 57, valid: false, margin: 0.002 };
for (const [x, y, expected] of [
  [a, b, -280],
  [b, a, 280],
] as const) {
  const located = locateBed(x, y, misleading);
  assert(located && Math.abs(located.ms - expected) < 1);
  assert(located.shortWindows >= 24);
}
assert(!locateBed(a, other, misleading));
const repeat = new Track();
for (let t = 0; t < 220; t++) repeat.add(t, a.pcm.get(t % 10)!);
assert(!locateBed(repeat, repeat, misleading));
console.log("Ambiguous envelope, unrelated and repeating beds passed");
// 8:1 box decimation of one broadband source with independent half-sample
// phases. Neither integer alignment can reconstruct the shared samples.
const x = new Track(),
  y = new Track();
const raw = Float32Array.from({ length: 220 * 960 + 4 }, () => rand());
for (let i = 0; i < 220; i++) {
  for (const [track, phase] of [
    [x, 0],
    [y, 4],
  ] as const) {
    const p = new Float32Array(120);
    for (let j = 0; j < 960; j++) p[j >> 3] += raw[i * 960 + j + phase] / 8;
    track.add(i + (phase ? 5 : 0), p);
  }
}
const half = locateBed(x, y, misleading);
assert(half && Math.abs(half.ms + 100) < 1);
console.log("Fractional resampling phase", half.ms, half.shortWindows);
