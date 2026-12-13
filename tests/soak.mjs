import { buildSync } from "esbuild";
import assert from "node:assert/strict";
let Processor,
  frames = 0,
  last = 0;
const sandbox = globalThis;
Object.assign(sandbox, {
  currentFrame: 0,
  sampleRate: 48000,
  AudioWorkletProcessor: class {
    port = {
      postMessage(m) {
        assert(Number.isFinite(m.rms));
        assert(m.t === frames++);
        last = m.applied;
      },
    };
  },
  registerProcessor: (_, v) => (Processor = v),
});
await import(
  "data:text/javascript;base64," +
    Buffer.from(
      buildSync({
        entryPoints: ["src/processor.ts"],
        write: false,
        bundle: true,
      }).outputFiles[0].text,
    ).toString("base64")
);
const line = new Processor(),
  input = [
    [new Float32Array(128).fill(0.05), new Float32Array(128).fill(0.12)],
  ],
  output = [[new Float32Array(128), new Float32Array(128)]];
for (let i = 6; i < 181; i++)
  line.port.onmessage({ data: { page: new Float32Array(96000) } });
const seconds = Number(process.env.SECONDS_TO_RUN || 10800);
for (let i = 0; i < seconds * 375; i++) {
  if (i % 22500 === 0)
    line.port.onmessage({
      data: { ms: ((i / 22500) % 4) * 60000, mono: false },
    });
  line.process(input, output);
  sandbox.currentFrame += 128;
  if (i % 225000 === 0) console.log(i / 375, last, process.memoryUsage().rss);
}
assert.equal(frames, seconds * 50);
console.log(
  "simulated seconds",
  seconds,
  "blocks",
  frames,
  "rss",
  process.memoryUsage().rss,
);
