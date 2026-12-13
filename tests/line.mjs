import assert from "node:assert/strict";
import { buildSync } from "esbuild";
import { runInNewContext } from "node:vm";
let Processor, metrics;
const sandbox = {
  sampleRate: 48000,
  currentFrame: 0,
  AudioWorkletProcessor: class {
    port = { postMessage: (m) => (metrics = m) };
  },
  registerProcessor: (name, p) => (Processor = p),
};
runInNewContext(
  buildSync({ entryPoints: ["src/processor.ts"], write: false, bundle: true })
    .outputFiles[0].text,
  sandbox,
);
const line = new Processor(),
  out = [new Float32Array(128), new Float32Array(128)];
const left = new Float32Array(128),
  right = new Float32Array(128);
function tick() {
  const result = line.process([[left, right]], [out]);
  sandbox.currentFrame += 128;
  return result;
}
line.port.onmessage({ data: { ms: 100 } });
left[0] = 1;
for (let i = 0; i < 20; i++) tick();
assert.equal(metrics.applied, 0);
for (let i = 0; i < 50; i++) tick();
assert.equal(metrics.applied, 100);
assert.equal(out[0][64], 1);
assert.equal(out[1][64], 0);
line.port.onmessage({ data: { mono: true, ms: 0 } });
for (let i = 0; i < 30; i++) tick();
assert.equal(out[1][0], 0.5);
left.fill(0.8);
right.fill(-0.2);
line.port.onmessage({ data: { mono: false, ms: 5000 } });
for (let i = 0; i < 2000; i++) tick();
assert.equal(metrics.applied, 5000);
assert(out[0][0] - out[1][0] > 0.99);
line.port.onmessage({ data: { mono: true, ms: 5000 } });
for (let i = 0; i < 10; i++) tick();
assert.equal(out[0][0], out[1][0]);
assert(Math.abs(out[0][0] - 0.3) < 1e-6);
assert(Math.abs(metrics.side[5] - 0.5) < 1e-6);
line.port.onmessage({ data: { mono: false, ms: 5000 } });
for (let i = 0; i < 4; i++) tick();
assert(out[0][0] - out[1][0] > 0.99);
left.fill(0);
right.fill(0);
left[0] = 1;
line.port.onmessage({ data: { mono: true, ms: 0 } });
for (let i = 0; i < 30; i++) tick();
line.written = line.cap - 2;
tick();
assert.equal(out[0][0], 0.5);
line.port.onmessage({ data: { stop: true } });
assert.equal(tick(), false);
assert.equal(line.ring.byteLength, 0);
console.log("Worklet simulation passed");

// Verify actual PCM and absolute sample positions across growth, retirement,
// page reuse, and the full delay limit.
sandbox.currentFrame = 0;
const stream = new Processor();
let frame = 0;
function render(seconds) {
  for (let n = 0; n < 375 * seconds; n++) {
    for (let i = 0; i < 128; i++) left[i] = frame + i;
    stream.process([[left, right]], [out]);
    sandbox.currentFrame += 128;
    frame += 128;
    if (!stream.fade) assert.equal(out[0][127], frame - 1 - stream.delay);
  }
}
function grow(n) {
  for (let i = 0; i < n; i++)
    stream.port.onmessage({ data: { page: new Float32Array(96000) } });
}
const send = (data) => stream.port.onmessage({ data });
grow(25);
send({ ms: 4521 });
render(33);
assert.equal(metrics.pages, 31);
send({ keep: 6 });
render(2);
assert.equal(metrics.pages, 6);
assert.equal(metrics.available, 5);
send({ ms: 180000 });
grow(175);
render(100);
assert.equal(metrics.applied, 4521);
assert.equal(metrics.available, 105);
render(76);
assert.equal(metrics.applied, 180000);
send({ ms: 0 });
send({ keep: 6 });
render(1);
assert.equal(metrics.pages, 181);
send({ keep: 6 });
render(1);
assert.equal(metrics.pages, 6);
send({ flush: true });
send({ ms: 4000 });
render(1);
assert.equal(metrics.applied, 0);
assert.equal(metrics.available, 1);
send({ stop: true });
assert.equal(stream.ring.byteLength, 0);
assert(!stream.pages.some(Boolean));
console.log("Adaptive delay growth, shrink, full range and release passed");
