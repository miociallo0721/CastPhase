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
line.written = line.cap - 2;
tick();
assert.equal(out[0][0], 0.5);
line.port.onmessage({ data: { stop: true } });
assert.equal(tick(), false);
console.log("Worklet simulation passed");
