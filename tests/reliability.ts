import assert from "node:assert/strict";
import { sessionHealth, type Reading } from "../src/health";
import { current, verify, interval, cadence } from "../src/evidence";
import { edit, forgetBaseline } from "../src/timing";
import { saveMix, findMix } from "../src/library";
import { Correction } from "../src/correction";
import { Timeline, search } from "../src/dsp";
const ctx = {
  ref: 1,
  now: 10000,
  clock: 500,
  picture: 0,
  loading: false,
  running: true,
  videoOnly: false,
  attention: false,
  correcting: false,
  verifying: false,
};
const r = {
  id: 1,
  t: 499,
  startedAt: 1,
  confirmedAt: 0,
  signed: 0,
  target: 0,
  applied: 0,
  available: 2,
  auto: true,
  trim: 0,
};
const a = {
  ...r,
  id: 2,
  stable: true,
  ms: 750,
  signed: 750,
  applied: 750,
  target: 750,
  confirmedAt: 9900,
  audio: { valid: true, score: 0.3 },
};
const state = (change: Partial<Reading> = {}, ref = {}, context = {}) =>
  sessionHealth(
    [
      { ...r, ...ref },
      { ...a, ...change },
    ],
    { ...ctx, ...context },
  );
assert.equal(sessionHealth([], ctx).health, "idle");
assert.equal(sessionHealth([r], ctx).health, "pairing");
assert.equal(state().health, "locked");
assert.equal(
  state({ ms: 0, signed: 0, applied: 0, target: 0 }).health,
  "locked",
);
assert.equal(state({ ms: -120, applied: 0, target: 0 }).health, "attention");
assert.equal(state({ ms: 1100 }).health, "attention");
assert.equal(
  state({ trim: 200, target: 950, applied: 950 }).states[1].residual,
  0,
);
assert.equal(state({ trim: 200, target: 950, applied: 950 }).health, "locked");
for (const ref of [{ interrupted: true }, { t: 100 }]) {
  const status = state({}, ref);
  assert.equal(status.health, "interrupted");
  assert.equal(status.states[1].condition, "interrupted");
  assert(!status.states[1].confirmed);
}
for (const [change, expected] of [
  [{ available: 0 }, "buffering"],
  [{ conflict: true }, "conflict"],
  [
    {
      check: {
        pending: true,
        epoch: 1,
        generation: 1,
        request: 1,
        start: 1,
        floor: 0,
      },
    },
    "verifying",
  ],
  [{ stable: false }, "holding"],
  [{ confirmedAt: 1 }, "holding"],
  [{ auto: false }, "manual"],
  [{ fading: true }, "correcting"],
  [{ confirmedAt: 0 }, "acquiring"],
] as const)
  assert.equal(state(change).health, expected);
for (const [context, expected] of [
  [{ running: false }, "interrupted"],
  [{ loading: true }, "buffering"],
  [{ verifying: true }, "verifying"],
  [{ correcting: true }, "correcting"],
  [{ attention: true }, "attention"],
] as const)
  assert.equal(state({}, {}, context).health, expected);
const stamp = { generation: 2, request: 6, epoch: 2 },
  check = { ...stamp, request: 4, start: 100, floor: 100 };
const d = {
  ...stamp,
  stable: true,
  watermarks: [254, 255],
  activity: [150, 130],
  audio: { valid: true },
  ms: 0,
};
assert(current(d, stamp, 1800) && verify(d, check, 3200, 255));
for (const old of [{ epoch: 1 }, { request: 5 }, { generation: 1 }])
  assert(!current({ ...d, ...old }, stamp, 1));
assert(!current(d, stamp, 3001));
for (const invalid of [
  { generation: 1 },
  { epoch: 1 },
  { request: 4 },
  { watermarks: [99, 255] },
  { activity: [90, 140] },
  { conflict: true },
  { stable: false },
  { audio: { valid: false } },
])
  assert(!verify({ ...d, ...invalid }, check, 3200, 255));
assert(!verify(d, check, 13000, 255));
const line = new Timeline();
for (let i = 1; i < 5; i++)
  assert.equal(line.update((i * interval(1900)) / 1000, 750).stable, i >= 2);
const timing = { auto: true, target: 750, trim: 0, base: 750 };
for (let i = 0; i < 3; i++) edit(timing, { kind: "delta", value: 100 });
assert.equal(timing.target, 1050);
edit(timing, { kind: "toggle", value: 0 });
edit(timing, { kind: "absolute", value: 650 });
edit(timing, { kind: "toggle", value: 0 });
assert.equal(timing.target, 1050);
edit(timing, { kind: "reset", value: 0 });
assert.equal(timing.target, 750);
const source = (id: number, site: string) => ({
  site,
  id,
  instance: String(id),
  volume: id / 10,
});
const one = source(1, "a"),
  two = source(2, "b"),
  three = source(3, "b"),
  four = source(4, "c");
Object.defineProperty(globalThis, "localStorage", {
  value: { mix: JSON.stringify([{ site: "legacy", volume: 0.8 }]) },
});
const session = { ref: 1, sources: [one, two, four] };
assert(saveMix(session));
assert.equal(JSON.parse(localStorage.mix).version, 2);
assert(findMix({ ref: 8, sources: [source(8, "legacy")] }));
assert.equal(
  findMix({ ...session, sources: [four, one, two] })?.values[1].instance,
  "2",
);
assert(!findMix({ ...session, ref: 2 }));
assert(!findMix({ ref: 1, sources: [one, two] }));
assert(saveMix({ ref: 1, sources: [one, two, three] }));
assert(!findMix({ ref: 1, sources: [one, three, two] }));
const f = new Map(
  Array.from({ length: 100 }, (_, i) => [
    i,
    Float32Array.of(Math.sin(i * 1.23)),
  ]),
);
assert.deepEqual(search(f, f, 99, 60, 30, 40), search(f, f, 99, 60, 30));
assert(!search(f, f, 99, 60, 30, 40)?.valid);
async function testCorrection() {
  const actions: string[] = [];
  let phase = "seek";
  Object.assign(globalThis, {
    chrome: {
      runtime: {
        sendMessage: async ({ action }: any) => {
          actions.push(action);
          return { phase, measurement: "over", retainedMs: 1900, errorMs: 900 };
        },
      },
    },
  });
  const c = new Correction();
  c.allowed = true;
  await c.start(1, 2, 1000, "auto");
  phase = "done";
  assert(await c.poll());
  assert(c.verifying);
  c.observe(2, 900, 0, false, 80);
  assert(c.verifying);
  c.observe(2, 900, 900, true, 80);
  assert.equal(c.status.result, "partial");
  c.cancel();
  phase = "seek";
  await c.start(1, 2, 1000, "auto");
  phase = "done";
  await c.poll();
  c.observe(2, -320, 0, true, 80);
  assert(c.suspended);
  assert.equal(c.status.result, "insufficient");
  c.cancel();
  phase = "seek";
  await c.start(1, 2, 1000, "auto");
  phase = "done";
  await c.poll();
  c.expire(Date.now() + 21000);
  assert.equal(c.status.result, "inconclusive");
  c.cancel();
  phase = "seek";
  await c.start(1, 2, 1000, "auto");
  phase = "permission";
  await c.poll();
  assert(c.suspended && !c.running);
  assert.equal(actions.at(-1), "cancel");
  c.cancel();
  c.allowed = true;
  phase = "seek";
  const now = Date.now;
  let time = now();
  Date.now = () => time;
  try {
    c.consider(1, 2, -1000);
    await new Promise((r) => setTimeout(r, 1));
    phase = "done";
    await c.poll();
    c.observe(2, -240, 0, true, 80);
    assert(!c.suspended);
    c.consider(1, 2, -240);
    assert(!c.running);
    time += 7000;
    phase = "seek";
    c.consider(1, 2, -240);
    await new Promise((r) => setTimeout(r, 1));
    assert.equal(c.status.requestedMs, 240);
    phase = "done";
    await c.poll();
    c.observe(2, -120, 0, true, 80);
    assert(c.suspended);
    c.cancel();
    c.allowed = true;
    for (let i = 0; i < 2; i++) {
      phase = "seek";
      c.consider(1, 2, -500);
      await new Promise((r) => setTimeout(r, 1));
      phase = "done";
      await c.poll();
      c.observe(2, 0, 0, true, 80);
      time += 7000;
    }
    c.consider(1, 2, -500);
    assert(c.suspended && !c.running);
  } finally {
    Date.now = now;
  }
  console.log(
    "Health, evidence, pacing, timing, mappings and correction ownership passed",
  );
}
void testCorrection();

const miss = { stable: false, recentLock: true, ms: null };
// CP-08: an unconfirmed observation is never an active green lock.
assert.equal(state(miss).health, "grace");
assert.notEqual(state(miss).health, "locked");
assert.equal(state(miss).states[1].confirmed, false);
assert.equal(state(miss).states[1].residual, null);
assert.equal(state({ ...miss, confirmedAt: 7000 }).health, "holding");
assert.equal(state({ ...miss, ms: 1000 }).health, "holding");
assert.equal(state({ ...miss, conflict: true }).health, "conflict");
assert.equal(state(miss, { interrupted: true }).health, "interrupted");
assert.equal(state(miss, {}, { loading: true }).health, "buffering");
assert.equal(
  state(
    { ms: -1600, signed: -1600, applied: 0, target: 0 },
    { target: 1600, applied: 1600 },
    { picture: 1610 },
  ).health,
  "locked",
);

// Exercise the same message protocol used by the popup's delayed window.
async function testVideoGrowth() {
  const { Relay, requiredDelay } = await import("../src/relay");
  const track = { auto: true, confirmed: true, signed: -300, request: 7 };
  const late = { ...track, signed: -1100, request: 6 };
  assert.equal(requiredDelay([track, late], 7), 1100);
  assert.equal(requiredDelay([late, track], 7), 1100);
  assert.equal(requiredDelay([track, { ...late, auto: false }], 7), 300);
  assert.equal(
    requiredDelay([track, { ...late, confirmed: false }], 7),
    undefined,
  );
  assert.equal(requiredDelay([track, late], 8), undefined);
  Object.defineProperty(globalThis, "window", {
    value: globalThis,
    configurable: true,
  });
  let started = 0;
  const relay = new Relay(
    "",
    undefined,
    1200,
    (reason) => assert.fail(reason),
    () => started++,
  );
  const viewer = new BroadcastChannel("castphase-" + relay.key);
  try {
    const wait = async (f: () => boolean) => {
      for (let i = 0; i < 100 && !f(); i++)
        await new Promise((resolve) => setTimeout(resolve, 5));
      assert(f());
    };
    viewer.postMessage({ type: "config", width: 640, height: 360, fps: 30 });
    const frame = (delay: number) =>
      viewer.postMessage({
        type: "progress",
        delay,
        playing: true,
        measured: delay,
        renderedAt: Date.now(),
        bytes: 5000,
        queued: delay,
      });
    frame(1200);
    await wait(() => started === 1);
    relay.follow(1700);
    relay.follow(undefined);
    relay.follow(1700);
    assert.equal(relay.delay, 1200);
    let extension = 0;
    viewer.onmessage = (e) => {
      if (e.data.type === "extend") extension = e.data.delay;
    };
    relay.follow(1700);
    await wait(() => extension > 1700);
    assert(!relay.playing);
    assert(relay.holdAudio);
    assert.equal(relay.outputDelay, 1200);
    frame(1200);
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert(!relay.playing);
    assert(relay.holdAudio);
    assert.equal(relay.outputDelay, 1200);
    frame(1200);
    frame(extension);
    await wait(() => relay.playing);
    assert.equal(relay.stats.measured, extension);
    assert.equal(started, 2);
    assert(!relay.holdAudio);
    relay.stats.renderedAt -= 1100;
    assert(relay.holdAudio);
    relay.stats.renderedAt = Date.now();
    assert.equal(relay.outputDelay, extension);
    const previous = extension;
    for (let i = 1; i <= 15; i++) relay.follow(600, i * 1000);
    assert.equal(relay.delay, previous);
    relay.follow(600, 16000);
    await wait(() => extension === previous - 40);
    assert.equal(relay.outputDelay, previous);
    frame(extension);
    await wait(() => relay.outputDelay === extension);
    assert.equal(started, 3);
    relay.follow(600, 17000);
    await wait(() => extension === previous - 100);
    frame(extension);
    await wait(() => relay.outputDelay === extension);
    relay.follow(undefined, 17000);
    relay.follow(600, 18000);
    assert.equal(relay.delay, extension);
    console.log("Video growth and stale frame rejection passed");
  } finally {
    relay.close("");
    viewer.close();
    Reflect.deleteProperty(globalThis, "window");
  }
}
testVideoGrowth().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

import { identifies, locateTile } from "../src/identity";
import {
  maxSources,
  mediaBudget,
  pcmBytes,
  videoBudget,
  budget,
} from "../src/video";
const pattern = Array.from({ length: 64 }, (_, i) => i % 2);
const pixels = new Uint8ClampedArray(
  pattern.flatMap((bit) => [bit * 255, bit * 255, bit * 255, 255]),
);
assert(identifies(pixels, pattern));
const tile = new Uint8ClampedArray(80 * 32 * 4).fill(128);
for (let y = 0; y < 16; y++)
  for (let x = 0; x < 64; x++) {
    const i = 4 * ((y >> 2) * 16 + (x >> 2));
    tile.set(pixels.subarray(i, i + 4), 4 * ((y + 5) * 80 + x + 13));
  }
assert(locateTile(tile, pattern));
assert(
  !locateTile(
    tile,
    pattern.map((n) => 1 - n),
  ),
);
pixels.fill(255, 0, 4);
assert(!identifies(pixels, pattern));
assert.equal(maxSources, 4);
assert(pcmBytes * maxSources + videoBudget <= mediaBudget);
assert(!budget(3840, 2160, 60, 180000).allowed);
for (const auto of [true, false]) {
  const s = {
    base: 4200,
    signed: 4200,
    auto,
    trim: 120,
    volume: 0.6,
    history: [1],
    autoTrim: 44,
  };
  forgetBaseline(s);
  assert.equal(s.base, 0);
  assert.equal(s.signed, 0);
  assert.equal(s.trim, auto ? 0 : 120);
  assert.equal(s.volume, 0.6);
  assert.equal(s.autoTrim, undefined);
  assert.deepEqual(s.history, []);
}
const slow = cadence(2200, 3, true);
const lines = [new Timeline(), new Timeline(), new Timeline()];
for (let i = 0; i < 12; i++) {
  const at = 1 + 2.2 * i;
  assert.equal(
    lines[i % 3].update(at, 750, 20, slow.gap / 1000).stable,
    i >= 3,
  );
}
assert(!lines[0].update(50, 750, 20, slow.gap / 1000).stable);
assert(!lines[1].update(24, 1200, 20, slow.gap / 1000).stable);
assert.equal(cadence(2200, 1, false).gap, 5000);
assert(!current(d, stamp, 3001));
console.log("CP-02, CP-05, CP-06, CP-07 and CP-08 passed");
const activePair = { activityAt: 9800, evidenceLimit: 9200, confirmedAt: 2500 };
assert.equal(state(activePair, { activityAt: 9999 }).health, "locked");
assert.equal(state(activePair, { activityAt: 7000 }).health, "holding");
assert.equal(
  state({ ...activePair, confirmedAt: 10 }, { activityAt: 9999 }).health,
  "holding",
);
assert.equal(
  state({ ...activePair, stable: false }, { activityAt: 9999 }).health,
  "holding",
);
