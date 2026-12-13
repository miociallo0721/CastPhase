// The live analyser always uses a 256-point transform.
const hann = Float64Array.from(
  { length: 240 },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 240),
);
const cos = Float64Array.from({ length: 128 }, (_, i) =>
  Math.cos((Math.PI * i) / 128),
);
const sin = Float64Array.from(
  { length: 128 },
  (_, i) => -Math.sin((Math.PI * i) / 128),
);
export function fft(
  x: Float64Array,
  y = new Float64Array(x.length),
  output = new Float64Array(x.length),
) {
  const n = x.length;
  y.fill(0);
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    while (j & b) {
      j ^= b;
      b >>= 1;
    }
    j ^= b;
    if (i < j) [x[i], x[j]] = [x[j], x[i]];
  }
  for (let k = 1; k < n; k *= 2)
    for (let j = 0; j < k; j++) {
      const index = (128 * j) / k;
      const c = n === 256 ? cos[index] : Math.cos((Math.PI * j) / k),
        s = n === 256 ? sin[index] : -Math.sin((Math.PI * j) / k);
      for (let i = j; i < n; i += 2 * k) {
        const a = x[i + k] * c - y[i + k] * s,
          b = x[i + k] * s + y[i + k] * c;
        x[i + k] = x[i] - a;
        y[i + k] = y[i] - b;
        x[i] += a;
        y[i] += b;
      }
    }
  for (let i = 0; i < output.length; i++) output[i] = Math.hypot(x[i], y[i]);
  return output;
}
export type Features = Map<number, Float32Array>;
export class Track {
  pcm = new Map<number, Float32Array>();
  texture = new Map<number, number>();
  features: Features = new Map();
  // Estimate a background level independently at each frequency. Speech
  // harmonics usually rise well above this slowly moving lower envelope.
  bed = new Float32Array(128);
  residual = new Float32Array(128);

  private frame = new Float32Array(240);
  private real = new Float64Array(256);
  private imaginary = new Float64Array(256);
  private magnitude = new Float64Array(128);
  last = -1;
  add(t: number, p: Float32Array) {
    this.last = t;
    this.pcm.set(t, p);
    const frame = this.frame;
    frame.set(this.pcm.get(t - 1) ?? p);
    frame.set(p, 120);
    p = frame;
    const x = this.real;
    x.fill(0, 240);
    let mean = 0;
    for (let i = 0; i < 240; i++) mean += p[i];
    mean /= 240;
    for (let i = 0; i < 240; i++) x[i] = (p[i] - mean) * hann[i];
    const f = fft(x, this.imaginary, this.magnitude),
      v = new Float32Array(16);
    // A dry voice has sparse harmonic spectra with near-empty pauses.
    // Require a persistent broadband floor or sustained non-silent energy.
    let powerSum = 0,
      logSum = 0;
    for (let k = 4; k < 118; k++) {
      const power = f[k] * f[k] + 1e-12;
      powerSum += power;
      logSum += Math.log(power);
    }
    this.texture.set(
      t,
      powerSum < 1e-6 ? 0 : (Math.exp(logSum / 114) * 114) / powerSum,
    );
    let norm = 0;
    for (let k = 2; k < 126; k++) {
      const power = f[k] + 0.00005;
      const base = this.bed[k] || power;
      this.bed[k] =
        base +
        Math.max(-base * 0.12, Math.min(base * 0.018, (power - base) * 0.2));
      const relative = power / (this.bed[k] + 0.00005);
      // Compress large, isolated spectral peaks instead of letting a
      // commentator's vowels dominate the entire frame.
      const level = Math.min(1.55, Math.log1p(relative));
      const delta = level - this.residual[k];
      this.residual[k] = level;
      const weight = k < 10 ? 0.85 : k < 75 ? 0.55 : 1;
      v[Math.floor(k / 8)] += weight * delta;
    }
    for (const z of v) norm += z * z;
    for (let j = 0; j < 16; j++) v[j] /= Math.sqrt(0.2 + norm);
    this.features.set(t, v);
    for (const k of this.features.keys()) {
      if (k >= t - 9400) break;
      this.features.delete(k);
      this.pcm.delete(k);
      this.texture.delete(k);
    }
  }
}
// Positive lag means the auxiliary event arrived earlier.
export function search(
  a: Features,
  b: Features,
  end: number,
  limit = 9000,
  n = 125,
  hint?: number,
) {
  const peaks = [] as {
    lag: number;
    score: number;
    windows: number[];
    count: number;
  }[];
  // Visit the neighbourhood of the last verified lag first. Still compare
  // against all global competitors. The best six suffice because only five
  // integer lags can be within two bins of the winner.
  // One bounded lookup table per input avoids two Map lookups for each
  // compared frame. Undefined slots preserve gaps in the captured history.
  const offset = end - limit - n + 1;
  const dense = (features: Features) =>
    Array.from({ length: limit + n }, (_, i) => features.get(offset + i));
  const left = dense(a),
    right = dense(b);
  const center = Math.min(limit, Math.max(-limit, Math.round(hint ?? 0)));
  const lo = hint == null ? -limit : Math.max(-limit, center - 25),
    hi = hint == null ? limit : Math.min(limit, center + 25);
  const better = (a: (typeof peaks)[number], b: (typeof peaks)[number]) =>
    b.score - a.score || a.lag - b.lag;
  for (const [from, to] of [
    [lo, hi],
    [-limit, lo - 1],
    [hi + 1, limit],
  ])
    for (let lag = from; lag <= to; lag++) {
      const t = end + Math.min(0, lag) - offset;
      if (!left[t] || !right[t - lag]) continue;
      let count = 0;
      const windows = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        const x = left[t - i],
          y = right[t - i - lag];
        if (!x || !y) continue;
        let dot = 0;
        for (let j = 0; j < x.length; j++) dot += x[j] * y[j];
        windows[Math.floor((3 * i) / n)] += dot;
        count++;
      }
      if (count < n * 0.88) continue;
      const score = windows.reduce((x, y) => x + y) / count;
      if (peaks.length === 6 && score < peaks[5].score) continue;
      peaks.push({
        lag,
        score,
        windows: windows.map((x) => (3 * x) / count),
        count,
      });
      peaks.sort(better);
      if (peaks.length > 6) peaks.pop();
    }
  const best = peaks[0];
  if (!best) return;
  const margin =
    best.score -
    (peaks.find((x) => Math.abs(x.lag - best.lag) > 2)?.score ?? 0);
  return {
    ...best,
    margin,
    valid:
      best.score > 0.19 && margin > 0.065 && Math.min(...best.windows) > 0.075,
  };
}
export function estimate(a: Track, b: Track, hint?: number) {
  const end = Math.min(a.last, b.last),
    m = search(
      a.features,
      b.features,
      end,
      Math.min(9000, Math.max(a.features.size, b.features.size)),
      125,
      hint,
    );
  if (!m) return;
  const t = end + Math.min(0, m.lag);
  const x = new Float32Array(120 * 104),
    y = x.slice();
  for (let i = 0; i < 104; i++) {
    const p = a.pcm.get(t - i),
      q = b.pcm.get(t - i - m.lag);
    if (p) x.set(p, (103 - i) * 120);
    if (q) y.set(q, (103 - i) * 120);
  }
  // Prefer intervals where both feeds are near their individual noise
  // floors. Verify the same delay across voice pauses, not just loud peaks.
  const level = (p: Float32Array) =>
    Float32Array.from({ length: 104 }, (_, j) => {
      let e = 0;
      for (let i = j * 120; i < (j + 1) * 120; i++) e += p[i] * p[i];
      return e;
    });
  const ex = level(x),
    ey = level(y),
    sortedX = ex.slice().sort(),
    sortedY = ey.slice().sort(),
    bx = sortedX[28],
    by = sortedY[28];
  function ambience(track: Track, end: number, energy: Float32Array) {
    let textured = 0;
    for (let i = 0; i < 104; i++)
      if ((track.texture.get(end - i) ?? 0) > 0.12) textured++;
    return { textured, floor: energy[12] / (energy[91] + 1e-15) };
  }
  const beds = [ambience(a, t, sortedX), ambience(b, t - m.lag, sortedY)];
  const background = beds.every((b) => b.textured >= 24 || b.floor > 0.012);
  const weights = ex.map(
    (v, i) =>
      Math.min(1, (1.6 * bx) / (v + 1e-12)) *
      Math.min(1, (1.6 * by) / (ey[i] + 1e-12)),
  );
  let peak = 0,
    shift = 0,
    coverage = 0;
  for (let i = 1; i < 103; i++) if (weights[i] > 0.35) coverage++;
  if (m.score > 0.048 && coverage >= 12)
    for (let d = -125; d <= 125; d++) {
      let xy = 0,
        xx = 0,
        yy = 0;
      for (let j = 2; j < 102; j++) {
        const w = weights[j];
        if (w < 0.18) continue;
        let uv = 0,
          uu = 0,
          vv = 0;
        for (let i = j * 120; i < (j + 1) * 120; i += 2) {
          const u = x[i] - 0.85 * x[i - 1],
            v = y[i - d] - 0.85 * y[i - d - 1];
          uv += u * v;
          uu += u * u;
          vv += v * v;
        }
        const scale = w / Math.sqrt(uu * vv + 1e-15);
        xy += scale * uv;
        xx += w;
        yy += w;
      }
      const r = Math.abs(xy) / Math.sqrt(xx * yy + 1e-15);
      if (r > peak) {
        peak = r;
        shift = d;
      }
    }
  return {
    ...m,
    peak,
    coverage,
    beds,
    background,
    ms: m.lag * 20 + shift / 6,
    valid:
      background &&
      coverage >= 12 &&
      m.margin > 0.025 &&
      ((m.valid && peak > 0.15) ||
        (peak > 0.32 && m.score > 0.07 && Math.min(...m.windows) > -0.01)),
  };
}
export class Timeline {
  points: { t: number; v: number }[] = [];
  update(t: number, v: number, tolerance = 15, maxGap = 5) {
    const p = this.points,
      last = p.at(-1);
    if (
      last &&
      (t <= last.t || t - last.t > maxGap || Math.abs(last.v - v) > tolerance)
    )
      p.length = 0;
    p.push({ t, v });
    if (p.length > 30) p.shift();
    const span = t - p[0].t;
    return {
      stable: p.length >= 2,
      drift: span > 5 ? (v - p[0].v) / span : null,
    };
  }
}
