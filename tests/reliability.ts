import assert from "node:assert/strict";
import { sessionHealth, type Reading } from "../src/health";
import { current, verify, interval } from "../src/evidence";
import { edit } from "../src/timing";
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
assert.equal(state(miss).health, "locked");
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
  const { Relay } = await import("../src/relay");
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
    frame(1200);
    frame(extension);
    await wait(() => relay.playing);
    assert.equal(relay.stats.measured, extension);
    assert.equal(started, 2);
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
