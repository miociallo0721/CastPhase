import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { estimate, Track } from "../src/dsp";
const run = (opts: string[], input: Buffer) =>
  execFileSync("ffmpeg", ["-loglevel", "error", ...opts], {
    input,
    maxBuffer: 8e6,
  });
const decode = (b: Buffer) =>
  new Float32Array(
    Uint8Array.from(run(["-i", "-", "-ar", "6000", "-f", "f32le", "-"], b))
      .buffer,
  );
function voice(lang: string, text: string) {
  return decode(
    execFileSync("espeak-ng", ["-v", lang, "--stdout", text], {
      maxBuffer: 4e6,
    }),
  );
}
const en = voice(
    "en",
    "What an incredible race. They are now approaching the final corner and the crowd is standing up to watch the finish.",
  ),
  fr = voice(
    "fr",
    "Les deux voitures sont très proches maintenant. Le public est debout et la course se termine bientôt. Quel spectacle ici ce soir.",
  );
const rms = (x: Float32Array) =>
  Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const pulse = new Float32Array(12000);
pulse[6000] = 1;
const decoded = decode(
  run(
    [
      "-ar",
      "6000",
      "-f",
      "f32le",
      "-i",
      "-",
      "-ar",
      "44100",
      "-b:a",
      "96k",
      "-f",
      "mp3",
      "-",
    ],
    Buffer.from(pulse.buffer),
  ),
);
const priming = decoded.indexOf(Math.max(...decoded)) - 6000;
const rows = [];
const control = !!process.env.CONTROL,
  compete = !!process.env.DUEL,
  dry = !!process.env.DRY;
for (const snr of [18, 6, 0, -6, -12]) {
  const errors: number[] = [],
    times: number[] = [];
  for (const lag of [-1411, -729, -121, 0, 306, 941, 1697, 2000]) {
    let seed = 9231 + lag;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647 - 0.5;
    }
    const bed = Float32Array.from(
      { length: 78000 },
      (_, i) =>
        rand() * (0.6 + 0.4 * Math.sin(i * 0.004)) +
        0.25 * Math.sin(i * 0.31 + Math.sin(i * 0.005) * 20),
    );
    function mix(offset: number, v: Float32Array, codec: boolean) {
      const scale = (rms(bed) / rms(v)) * 10 ** (-snr / 20);
      let y = Float32Array.from(
        { length: 54000 },
        (_, i) =>
          0.14 *
          ((dry ? 0 : bed[i + 12000 + offset * 6]) +
            scale *
              v[
                (i +
                  (codec && dry
                    ? 12000 + lag * 6
                    : codec && compete
                      ? 2550
                      : 0)) %
                  v.length
              ]),
      );
      if (codec)
        y = decode(
          run(
            [
              "-ar",
              "6000",
              "-f",
              "f32le",
              "-i",
              "-",
              "-ar",
              "44100",
              "-b:a",
              "96k",
              "-f",
              "mp3",
              "-",
            ],
            Buffer.from(y.buffer),
          ),
        );
      return y;
    }
    const x = mix(0, en, false);
    if (control) for (let i = 0; i < bed.length; i++) bed[i] = rand() * 0.85;
    const y = mix(lag, control || compete || dry ? en : fr, true);
    const a = new Track(),
      b = new Track();
    // Streaming MP3 includes encoder priming. Measure it with a separate impulse.
    const expected = (dry ? 2000 + lag : lag) - priming / 6;
    let last: number | undefined;
    for (let i = 0; i < 450; i++) {
      a.add(i, x.slice(i * 120, i * 120 + 120));
      b.add(i, y.slice(i * 120, i * 120 + 120));
      if (i % 50 !== 49) continue;
      const m = estimate(a, b);
      if (m?.valid && last !== undefined && Math.abs(m.ms - last) < 20) {
        errors.push(Math.abs(m.ms - expected));
        times.push((i + 1) / 50);
        break;
      }
      last = m?.valid ? m.ms : undefined;
    }
  }
  errors.sort((a, b) => a - b);
  rows.push({ snr, n: 8, accepted: errors.length, errors, times });
}
mkdirSync("artifacts/results", { recursive: true });
writeFileSync(
  compete
    ? "artifacts/results/duel.json"
    : dry
      ? "artifacts/results/dry.json"
      : control
        ? "artifacts/results/voice-only.json"
        : "artifacts/results/speech.json",
  JSON.stringify({ priming, rows }, null, 2),
);

for (const row of rows) {
  if (dry || control)
    assert.equal(row.accepted, 0, "Speech alone must not lock");
  else {
    assert(
      row.errors.every((x) => x < 20),
      "Locked to the wrong shared event",
    );
    if (!compete) assert(row.accepted >= 6, "Background recall regression");
  }
}
