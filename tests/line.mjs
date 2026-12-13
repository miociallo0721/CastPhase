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
