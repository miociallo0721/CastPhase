import type { Track, estimate } from "./dsp";
// Independent short windows on the stereo difference tolerate local clock slips.
// Require distinctive broadband material and reject isolated or periodic peaks.
export function consensus(a: Track, b: Track, m: ReturnType<typeof estimate>) {
  if (
    !m ||
    !m.background ||
    m.beds.some((x) => x.textured < 50) ||
    m.score < 0.075 ||
    m.margin < 0.025 ||
    Math.min(...m.windows) < 0
  )
    return;
  const end = Math.min(a.last, b.last) + Math.min(0, m.lag);
  const votes: { shift: number; index: number; peak: number }[] = [];
  const y = new Float32Array(600),
    scores = new Float32Array(289);
  for (let j = 0; j < 48; j++) {
    const t = end - 3 - j * 2;
    const x = a.pcm.get(t);
    if (!x) continue;
    let ready = true;
    for (let k = 0; k < 5; k++) {
      const p = b.pcm.get(t - m.lag - 2 + k);
      if (!p) {
        ready = false;
        break;
      }
      y.set(p, k * 120);
    }
    if (!ready) continue;
    let peak = 0,
      shift = 0,
      energy = 0;
    for (let i = 1; i < 120; i++) energy += (x[i] - x[i - 1]) ** 2;
    if (energy < 1e-7) continue;
    for (let d = -144; d <= 144; d++) {
      let cross = 0,
        power = 0;
      for (let i = 1, k = 241 - d; i < 120; i++, k++) {
        const v = y[k] - y[k - 1];
        cross += (x[i] - x[i - 1]) * v;
        power += v * v;
      }
      const r = (scores[d + 144] =
        Math.abs(cross) / Math.sqrt(energy * power + 1e-18));
      if (r > peak) {
        peak = r;
        shift = d;
      }
    }
    if (peak < 0.58) continue;
    let rival = 0;
    for (let d = -144; d <= 144; d++)
      if (Math.abs(d - shift) > 5) rival = Math.max(rival, scores[d + 144]);
    if (peak - rival > 0.14) votes.push({ shift, index: j, peak });
  }
  if (votes.length < 18) return;
  const shifts = votes.map((v) => v.shift).sort((x, y) => x - y);
  const median = shifts[shifts.length >> 1];
  const group = votes.filter((v) => Math.abs(v.shift - median) <= 24);
  if (
    group.length < Math.max(18, 0.7 * votes.length) ||
    [0, 1, 2].some(
      (k) => group.filter((v) => Math.floor(v.index / 16) === k).length < 4,
    )
  )
    return;
  return {
    ...m,
    ms: 20 * m.lag + median / 6,
    valid: true,
    shortWindows: group.length,
    localPeak: group.reduce((n, v) => n + v.peak, 0) / group.length,
  };
}
