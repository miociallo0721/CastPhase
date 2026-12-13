import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { runInNewContext } from "node:vm";
const bundle = (name) =>
  buildSync({
    entryPoints: ["src/" + name + ".ts"],
    write: false,
    bundle: true,
    globalName: "entry",
  }).outputFiles[0].text;
const native = bundle("native");
function exercise(action, stall, interrupt) {
  const video = Object.assign(new EventTarget(), {
    tagName: "VIDEO",
    playbackRate: 1,
    paused: false,
    ended: false,
    isConnected: true,
    seeking: false,
    readyState: 4,
    currentTime: 10,
    seekable: { length: 1, start: () => 0, end: () => 60 },
  });
  let now = 0,
    timer;
  const world = {
    window: {
      setInterval: (f) => {
        timer = f;
        return 1;
      },
    },
    performance: { now: () => now },
    clearInterval: () => (timer = undefined),
    document: { querySelectorAll: () => [video] },
  };
  runInNewContext(native, world);
  const run = (cmd) => world.entry.controlPlayer(cmd, "id", 1);
  const advance = () => {
    now += 100;
    if (now > stall) video.currentTime += video.playbackRate * 0.1;
    timer?.();
  };
  assert.equal(run(action).phase, "seek");
  video.dispatchEvent(new Event("seeking"));
  if (
    interrupt === "early" ||
    interrupt === "verify" ||
    interrupt === "pause" ||
    interrupt === "removed" ||
    interrupt === "buffer"
  ) {
    while (
      now < (interrupt === "early" ? 100 : interrupt === "buffer" ? 2200 : 1200)
    )
      advance();
    if (interrupt === "removed") video.isConnected = false;
    else if (interrupt === "buffer") video.readyState = 1;
    else if (interrupt === "pause") {
      video.paused = true;
      video.dispatchEvent(new Event("pause"));
    } else if (interrupt === "early") video.dispatchEvent(new Event("seeking"));
    else {
      video.playbackRate = 1.2;
      video.dispatchEvent(new Event("ratechange"));
    }
    if (timer) advance();
    assert(!timer);
    assert.equal(
      run("poll").phase,
      interrupt === "removed" ? "lost" : "interrupted",
    );
    assert.equal(video.playbackRate, interrupt === "verify" ? 1.2 : 1);
    if (interrupt === "pause") assert(video.paused);
    return;
  }
  while (now < 2200) advance();
  if (action === "seek" || stall > 600 || stall < 100) {
    assert.equal(video.playbackRate, 1);
    const result = run("poll");
    assert.equal(result.phase, "done");
    assert.equal(result.measurement, stall > 80 ? "over" : "within");
    assert.equal(result.errorMs, stall);
    assert.equal(result.retainedMs, 1000 + stall);
    return;
  }
  assert.equal(video.playbackRate, 1.05);
  assert(run("poll").recovery);
  if (interrupt === "cancel") run("cancel");
  if (interrupt === "rate") video.playbackRate = 1.25;
  if (interrupt === "seek") video.dispatchEvent(new Event("seeking"));
  while (timer && now < 15000) advance();
  assert(!timer);
  assert.equal(video.playbackRate, interrupt === "rate" ? 1.25 : 1);
  if (!interrupt) {
    const state = run("poll");
    assert.equal(state.phase, "done");
    assert(Math.abs(state.retainedMs - 1000) < 60);
  }
}
for (const interruption of [undefined, "cancel", "rate", "seek"])
  exercise("auto", 300, interruption);
for (const phase of ["early", "verify", "pause", "removed", "buffer"])
  exercise("auto", 300, phase);
for (const stall of [200, 400, 500, 700, 800, 1000, 1500, 2000])
  exercise("auto", stall);
exercise("auto", 0);
exercise("auto", 900);
exercise("seek", 300);
const results = [],
  self = {
    postMessage: (m) => {
      if (m.id) results.push(m);
    },
  };
runInNewContext(bundle("worker"), { self, performance });
const send = (data) => self.onmessage({ data });
for (let t = 0; t < 90; t++) {
  const v = Float32Array.from(
    { length: 144 },
    (_, i) => Math.sin((i + 1) * (t + 1) * 1.739) / 8.5,
  );
  for (const id of [1, 2]) send({ id, t, v });
  if ([70, 80, 89].includes(t)) send({ ref: 1, tick: t, mode: "video" });
}
assert(results.at(-1).stable);
send({ ref: 1, tick: 110, mode: "video" });
assert(!results.at(-1).stable);
assert.equal(results.at(-1).ms, undefined);
console.log(
  "Simulated seek recovery, cancellation and stale picture rejection passed",
);
// Two mono inputs with a 280 ms offset and deterministic short sample slips.
send({ reset: true });
let seed = 7;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647 - 0.5;
}
const side = new Float32Array(120);
for (let i = 0; i < 230; i++) {
  const pcm = Float32Array.from({ length: 120 }, rand);
  send({ id: 1, t: i, p: pcm, side });
  send({
    id: 2,
    t: i + 14,
    p: pcm.map((_, j) => pcm[(j + (i % 9)) % 120]),
    side,
  });
  if (i === 205 || i === 220)
    send({ ref: 1, tick: Math.round(i / 5), mode: "audio" });
}
const local = results.at(-1);
assert(local.stable && Math.abs(local.ms + 280) < 2);
assert.equal(local.audio.method, "broadband");
send({ ref: 1, tick: 60, mode: "audio" });
assert.equal(results.at(-1).ms, undefined);
console.log("Mono slips and stale audio rejection passed", local.ms);
// Full-spectrum energy alone must never be a reason to lock.
send({ reset: true });
for (let i = 0; i < 400; i++) {
  for (const id of [1, 2])
    send({ id, t: i, p: Float32Array.from({ length: 120 }, rand), side });
  if (i >= 200 && i % 25 === 0) {
    send({ ref: 1, tick: i / 5, mode: "audio" });
    assert.equal(results.at(-1).ms, undefined);
  }
}
console.log("Independent mono noise rejected");
// Four visual sources under a shared query. Duplicate queries and frozen
// reference pixels must not re-confirm the previous lag.
send({ reset: true });
for (let t = 0; t < 112; t++) {
  const v = Float32Array.from(
    { length: 144 },
    (_, i) => Math.sin((i + 1) * (t + 1) * 1.739) / 8.5,
  );
  for (const id of [1, 2, 3, 4])
    send({ id, t, v: id === 1 && t >= 90 ? new Float32Array(144) : v });
  if ([70, 89, 111].includes(t)) {
    send({
      ref: 1,
      mode: "video",
      tick: t,
      request: t,
      epoch: 5,
      generation: 2,
    });
    const group = results.slice(-3);
    assert.deepEqual(
      group.map((x) => x.id),
      [2, 3, 4],
    );
    assert(group.every((x) => x.epoch === 5 && x.request === t));
    if (t === 89) assert(group.every((x) => x.stable && x.ms === 0));
    if (t === 111) assert(group.every((x) => !x.stable && x.ms === undefined));
  }
}
send({ drop: true, id: 3 });
send({ ref: 1, mode: "video", tick: 111, request: 112 });
assert.deepEqual(
  results.slice(-2).map((x) => x.id),
  [2, 4],
);
assert(results.slice(-2).every((x) => !x.stable));
send({ reset: true });
const count = results.length;
send({ ref: 1, mode: "audio", tick: 112 });
assert.equal(results.length, count);
console.log("Four-source freeze, duplicate and release checks passed");
// Sparse motion near sampling boundaries with an odd number of ticks of lag.
for (let t = 0; t < 100; t++) {
  for (const id of [1, 2]) {
    const tick = t - (id === 2 ? 13 : 0);
    const v = Float32Array.from({ length: 144 }, (_, i) =>
      tick % 4 === 0 ? Math.sin((i + 1) * (tick + 1) * 1.739) / 8.5 : 0,
    );
    send({ id, t, v });
  }
  if (t === 80 || t === 96)
    send({ ref: 1, mode: "video", tick: t, request: t });
}
assert(results.at(-1).stable);
assert.equal(results.at(-1).ms, -1300);
console.log("Sparse motion reacquired", results.at(-1).ms);
