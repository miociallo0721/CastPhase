import type { Track, estimate } from "./dsp";
// Independent short windows tolerate local clock slips.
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
  const result = localVotes(a, b, m.lag);
  if (result) return { ...m, ...result };
}
function localVotes(a: Track, b: Track, lag: number) {
  const end = Math.min(a.last, b.last) + Math.min(0, lag);
  const votes: { shift: number; index: number; peak: number }[] = [];
  const y = new Float32Array(600),
    scores = new Float32Array(289);
  for (let j = 0; j < 48; j++) {
    const t = end - 3 - j * 2;
    const x = a.pcm.get(t);
    if (!x) continue;
    let ready = true;
    for (let k = 0; k < 5; k++) {
      const p = b.pcm.get(t - lag - 2 + k);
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
    ms: 20 * lag + median / 6,
    valid: true,
    shortWindows: group.length,
    localPeak: group.reduce((n, v) => n + v.peak, 0) / group.length,
  };
}

// A periodic volume envelope can obscure the spectral winner. Locate a
// distinctive 20 ms slice in each direction, then verify across 48 windows.
export function locateBed(
  a: Track,
  b: Track,
  m: NonNullable<ReturnType<typeof estimate>>,
) {
  const end = Math.min(a.last, b.last);
  for (const [x, y, sign] of [
    [a, b, 1],
    [b, a, -1],
  ] as const) {
    const samples = new Float32Array(202 * 120);
    for (let j = 0; j < 202; j++) {
      const p = y.pcm.get(end - 201 + j);
      if (p) samples.set(p, j * 120);
    }
    for (const back of [1, 18, 39]) {
      const p = x.pcm.get(end - back);
      if (!p) continue;
      const stop = (201 - back) * 120;
      let energy = 0,
        power = 0,
        peak = 0,
        second = 0,
        at = 0;
      for (let i = 0; i < 120; i++) {
        energy += p[i] * p[i];
        power += samples[i] * samples[i];
      }
      if (energy < 1e-7) continue;
      for (let k = 0; k <= stop; k++) {
        let xy = 0;
        for (let i = 0; i < 120; i++) xy += p[i] * samples[k + i];
        const score = Math.abs(xy) / Math.sqrt(energy * power + 1e-15);
        if (score > peak) {
          if (k - at > 5) second = peak;
          at = k;
          peak = score;
        } else if (k - at > 5) second = Math.max(second, score);
        power += samples[k + 120] ** 2 - samples[k] ** 2;
      }
      if (peak < 0.65 || peak - second < 0.14) continue;
      const lag = sign * Math.round((stop - at) / 120);
      const votes = localVotes(a, b, lag);
      if (votes && votes.shortWindows >= 24)
        return {
          ...m,
          ...votes,
          lag,
          peak,
          score: votes.localPeak,
          margin: peak - second,
          valid: true,
        };
    }
  }
}
