"use strict";
(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/consensus.ts
  function consensus(a, b, m) {
    if (!m || !m.background || m.beds.some((x) => x.textured < 50) || m.score < 0.075 || m.margin < 0.025 || Math.min(...m.windows) < 0)
      return;
    const result = localVotes(a, b, m.lag);
    if (result) return { ...m, ...result };
  }
  function smooth(input, out) {
    let mean = 0;
    for (let i = 0; i < 120; i++) mean += input[i];
    mean /= 120;
    for (let i = 0; i < 120; i++)
      out[i] = ((input[i - 1] ?? input[i]) + 2 * input[i] + (input[i + 1] ?? input[i])) * 0.25 - mean;
  }
  function localVotes(a, b, lag, filtered = false) {
    const end = Math.min(a.last, b.last) + Math.min(0, lag);
    const votes = [];
    const probe = new Float32Array(120), y = new Float32Array(600), scores = new Float32Array(289);
    for (let j = 0; j < 48; j++) {
      const t = end - 3 - j * 2;
      const raw = a.pcm.get(t);
      if (!raw) continue;
      if (filtered) smooth(raw, probe);
      const x = filtered ? probe : raw;
      let ready = true;
      for (let k = 0; k < 5; k++) {
        const p = b.pcm.get(t - lag - 2 + k);
        if (!p) {
          ready = false;
          break;
        }
        if (filtered) smooth(p, y.subarray(k * 120, (k + 1) * 120));
        else y.set(p, k * 120);
      }
      if (!ready) continue;
      let peak = 0, shift = 0, energy = 0;
      for (let i = 1; i < 120; i++)
        energy += (filtered ? x[i] : x[i] - x[i - 1]) ** 2;
      if (energy < 1e-7) continue;
      for (let d = -144; d <= 144; d++) {
        let cross = 0, power = 0;
        for (let i = 1, k = 241 - d; i < 120; i++, k++) {
          const v = filtered ? y[k] : y[k] - y[k - 1];
          cross += (filtered ? x[i] : x[i] - x[i - 1]) * v;
          power += v * v;
        }
        const r = scores[d + 144] = Math.abs(cross) / Math.sqrt(energy * power + 1e-18);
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
    const shifts = votes.map((v) => v.shift).sort((x, y2) => x - y2);
    const median = shifts[shifts.length >> 1];
    const group = votes.filter((v) => Math.abs(v.shift - median) <= 24);
    if (group.length < Math.max(18, 0.7 * votes.length) || [0, 1, 2].some(
      (k) => group.filter((v) => Math.floor(v.index / 16) === k).length < 4
    ))
      return;
    return {
      ms: 20 * lag + median / 6,
      valid: true,
      shortWindows: group.length,
      localPeak: group.reduce((n, v) => n + v.peak, 0) / group.length
    };
  }
  function locateBed(a, b, m) {
    const end = Math.min(a.last, b.last);
    const samples = new Float32Array(202 * 120), p = new Float32Array(120);
    for (const [x, y, sign] of [
      [a, b, 1],
      [b, a, -1]
    ]) {
      samples.fill(0);
      for (let j = 0; j < 202; j++) {
        const p2 = y.pcm.get(end - 201 + j);
        if (p2) smooth(p2, samples.subarray(j * 120, (j + 1) * 120));
      }
      for (const back of [1, 18, 39]) {
        const raw = x.pcm.get(end - back);
        if (!raw) continue;
        smooth(raw, p);
        const stop = (201 - back) * 120;
        let energy = 0, power = 0, peak = 0, second = 0, at = 0;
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
        const votes = localVotes(a, b, lag, true);
        if (votes && votes.shortWindows >= 24)
          return {
            ...m,
            ...votes,
            lag,
            peak,
            score: votes.localPeak,
            margin: peak - second,
            valid: true
          };
      }
    }
  }
  var init_consensus = __esm({
    "src/consensus.ts"() {
      "use strict";
    }
  });

  // src/dsp.ts
  function fft(x, y = new Float64Array(x.length), output = new Float64Array(x.length)) {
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
        const index = 128 * j / k;
        const c = n === 256 ? cos[index] : Math.cos(Math.PI * j / k), s = n === 256 ? sin[index] : -Math.sin(Math.PI * j / k);
        for (let i = j; i < n; i += 2 * k) {
          const a = x[i + k] * c - y[i + k] * s, b = x[i + k] * s + y[i + k] * c;
          x[i + k] = x[i] - a;
          y[i + k] = y[i] - b;
          x[i] += a;
          y[i] += b;
        }
      }
    for (let i = 0; i < output.length; i++) output[i] = Math.hypot(x[i], y[i]);
    return output;
  }
  function search(a, b, end, limit = 9e3, n = 125, hint) {
    const peaks = [];
    const offset = end - limit - n + 1;
    const dense = (features) => Array.from({ length: limit + n }, (_, i) => features.get(offset + i));
    const left = dense(a), right = dense(b);
    const center = Math.min(limit, Math.max(-limit, Math.round(hint ?? 0)));
    const lo = hint == null ? -limit : Math.max(-limit, center - 25), hi = hint == null ? limit : Math.min(limit, center + 25);
    const better = (a2, b2) => b2.score - a2.score || a2.lag - b2.lag;
    for (const [from, to] of [
      [lo, hi],
      [-limit, lo - 1],
      [hi + 1, limit]
    ])
      for (let lag = from; lag <= to; lag++) {
        const t = end + Math.min(0, lag) - offset;
        if (!left[t] || !right[t - lag]) continue;
        let count = 0;
        const windows = [0, 0, 0];
        for (let i = 0; i < n; i++) {
          const x = left[t - i], y = right[t - i - lag];
          if (!x || !y) continue;
          let dot = 0;
          for (let j = 0; j < x.length; j++) dot += x[j] * y[j];
          windows[Math.floor(3 * i / n)] += dot;
          count++;
        }
        if (count < n * 0.88) continue;
        const score = windows.reduce((x, y) => x + y) / count;
        if (peaks.length === 6 && score < peaks[5].score) continue;
        peaks.push({
          lag,
          score,
          windows: windows.map((x) => 3 * x / count),
          count
        });
        peaks.sort(better);
        if (peaks.length > 6) peaks.pop();
      }
    const best = peaks[0];
    if (!best) return;
    const margin = best.score - (peaks.find((x) => Math.abs(x.lag - best.lag) > 2)?.score ?? 0);
    return {
      ...best,
      margin,
      valid: best.score > 0.19 && margin > 0.065 && Math.min(...best.windows) > 0.075
    };
  }
  function estimate(a, b, hint) {
    const end = Math.min(a.last, b.last), m = search(
      a.features,
      b.features,
      end,
      Math.min(9e3, Math.max(a.features.size, b.features.size)),
      125,
      hint
    );
    if (!m) return;
    const t = end + Math.min(0, m.lag);
    const x = new Float32Array(120 * 104), y = x.slice();
    for (let i = 0; i < 104; i++) {
      const p = a.pcm.get(t - i), q = b.pcm.get(t - i - m.lag);
      if (p) x.set(p, (103 - i) * 120);
      if (q) y.set(q, (103 - i) * 120);
    }
    const level = (p) => Float32Array.from({ length: 104 }, (_, j) => {
      let e = 0;
      for (let i = j * 120; i < (j + 1) * 120; i++) e += p[i] * p[i];
      return e;
    });
    const ex = level(x), ey = level(y), sortedX = ex.slice().sort(), sortedY = ey.slice().sort(), bx = sortedX[28], by = sortedY[28];
    function ambience(track, end2, energy) {
      let textured = 0;
      for (let i = 0; i < 104; i++)
        if ((track.texture.get(end2 - i) ?? 0) > 0.12) textured++;
      return { textured, floor: energy[12] / (energy[91] + 1e-15) };
    }
    const beds = [ambience(a, t, sortedX), ambience(b, t - m.lag, sortedY)];
    const background = beds.every((b2) => b2.textured >= 24 || b2.floor > 0.012);
    const weights = ex.map(
      (v, i) => Math.min(1, 1.6 * bx / (v + 1e-12)) * Math.min(1, 1.6 * by / (ey[i] + 1e-12))
    );
    let peak = 0, shift = 0, coverage = 0;
    for (let i = 1; i < 103; i++) if (weights[i] > 0.35) coverage++;
    if (m.score > 0.048 && coverage >= 12)
      for (let d = -125; d <= 125; d++) {
        let xy = 0, xx = 0, yy = 0;
        for (let j = 2; j < 102; j++) {
          const w = weights[j];
          if (w < 0.18) continue;
          let uv = 0, uu = 0, vv = 0;
          for (let i = j * 120; i < (j + 1) * 120; i += 2) {
            const u = x[i] - 0.85 * x[i - 1], v = y[i - d] - 0.85 * y[i - d - 1];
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
      valid: background && coverage >= 12 && m.margin > 0.025 && (m.valid && peak > 0.15 || peak > 0.32 && m.score > 0.07 && Math.min(...m.windows) > -0.01)
    };
  }
  var hann, cos, sin, Track, Timeline;
  var init_dsp = __esm({
    "src/dsp.ts"() {
      "use strict";
      hann = Float64Array.from(
        { length: 240 },
        (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / 240)
      );
      cos = Float64Array.from(
        { length: 128 },
        (_, i) => Math.cos(Math.PI * i / 128)
      );
      sin = Float64Array.from(
        { length: 128 },
        (_, i) => -Math.sin(Math.PI * i / 128)
      );
      Track = class {
        pcm = /* @__PURE__ */ new Map();
        texture = /* @__PURE__ */ new Map();
        features = /* @__PURE__ */ new Map();
        // Estimate a background level independently at each frequency. Speech
        // harmonics usually rise well above this slowly moving lower envelope.
        bed = new Float32Array(128);
        residual = new Float32Array(128);
        frame = new Float32Array(240);
        real = new Float64Array(256);
        imaginary = new Float64Array(256);
        magnitude = new Float64Array(128);
        last = -1;
        add(t, p) {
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
          const f = fft(x, this.imaginary, this.magnitude), v = new Float32Array(16);
          let powerSum = 0, logSum = 0;
          for (let k = 4; k < 118; k++) {
            const power = f[k] * f[k] + 1e-12;
            powerSum += power;
            logSum += Math.log(power);
          }
          this.texture.set(
            t,
            powerSum < 1e-6 ? 0 : Math.exp(logSum / 114) * 114 / powerSum
          );
          let norm = 0;
          for (let k = 2; k < 126; k++) {
            const power = f[k] + 5e-5;
            const base = this.bed[k] || power;
            this.bed[k] = base + Math.max(-base * 0.12, Math.min(base * 0.018, (power - base) * 0.2));
            const relative = power / (this.bed[k] + 5e-5);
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
      };
      Timeline = class {
        points = [];
        update(t, v, tolerance = 15, maxGap = 5) {
          const p = this.points, last = p.at(-1);
          if (last && (t <= last.t || t - last.t > maxGap || Math.abs(last.v - v) > tolerance))
            p.length = 0;
          p.push({ t, v });
          if (p.length > 30) p.shift();
          const span = t - p[0].t;
          return {
            stable: p.length >= 2,
            drift: span > 5 ? (v - p[0].v) / span : null
          };
        }
      };
    }
  });

  // src/worker.ts
  var require_worker = __commonJS({
    "src/worker.ts"() {
      init_consensus();
      init_dsp();
      var tracks = /* @__PURE__ */ new Map();
      self.onmessage = ({ data: d }) => {
        if (d.drop) {
          tracks.delete(d.id);
          return;
        }
        if (d.reset) {
          tracks.clear();
          return;
        }
        if (d.check) {
          for (const t of tracks.values()) t.line.points = [];
          return;
        }
        if (d.ref) {
          const start = performance.now(), r = tracks.get(d.ref);
          if (r)
            for (const [id, b] of tracks) {
              if (id === d.ref || d.only && d.only !== id) continue;
              const hint = d.hints?.[id];
              const a2 = [r.a.last, b.a.last], v2 = [r, b].map((t) => t.videoTick);
              const fresh = (w, old) => w.every((n, i) => n > (old?.[i] ?? -1));
              const audioFresh = fresh(a2, b.lastA) && Math.min(...a2) >= d.tick * 5 - 25 && Math.min(r.audioAt, b.audioAt) >= d.tick * 5 - 50;
              const visualFresh = fresh(v2, b.lastV) && Math.min(...v2) >= d.tick - 5 && Math.min(r.motionAt, b.motionAt) >= d.tick * 5 - 50;
              if (audioFresh) b.lastA = a2;
              if (visualFresh) b.lastV = v2;
              const side = audioFresh && d.mode !== "video" && r.side && b.side && r.side.last === r.a.last && b.side.last === b.a.last ? estimate(r.side, b.side, hint / 20 || void 0) : void 0;
              const verified = side && !side.valid && r.side && b.side ? consensus(r.side, b.side, side) : void 0;
              const match = !audioFresh || d.mode === "video" ? void 0 : side?.valid ? side : verified ?? estimate(r.a, b.a, hint / 20 || void 0);
              let best = match, method = side?.valid || verified ? "side" : "masked";
              if (audioFresh && d.mode !== "video" && !best?.valid) {
                for (const [x, y] of [
                  [r.side, b.a],
                  [r.a, b.side]
                ]) {
                  if (!x || !y || x.last !== r.a.last || y.last !== b.a.last)
                    continue;
                  const mixed = estimate(x, y, hint / 20 || void 0);
                  if (mixed?.valid && mixed.peak > 0.35 && mixed.margin > 0.055) {
                    best = mixed;
                    method = "cross";
                    break;
                  }
                }
              }
              if (audioFresh && d.mode !== "video" && !best?.valid && !r.side && !b.side) {
                if (match?.beds.every((x) => x.textured >= 80 && x.floor > 0.01)) {
                  const local = consensus(r.a, b.a, match);
                  if (local && local.shortWindows >= 24) {
                    best = local;
                    method = "broadband";
                  }
                }
              }
              if (match && !best?.valid && match.background && match.score > 0.07 && match.beds.every((x) => x.textured >= 80) && !r.side && !b.side) {
                const local = locateBed(r.a, b.a, match);
                if (local) {
                  best = local;
                  method = "bed-votes";
                }
              }
              const audio = best ? { ...best, method } : void 0;
              let video = !visualFresh || d.mode === "audio" ? void 0 : search(
                r.v,
                b.v,
                Math.min(...v2),
                1800,
                45,
                hint / 100 || void 0
              );
              if (visualFresh && d.mode !== "audio" && (!video?.valid || video.score <= 0.31 || video.margin <= 0.14)) {
                const end = Math.floor(Math.min(...v2) / 2);
                const slow = search(
                  r.coarse,
                  b.coarse,
                  end,
                  900,
                  25,
                  hint / 200 || void 0
                );
                if (slow?.valid && slow.score > 0.31 && slow.margin > 0.14) {
                  const coarseLag = slow.lag * 2;
                  const refined = video?.valid && video.margin > 0.14 && Math.abs(video.lag - coarseLag) === 1;
                  video = { ...slow, lag: refined ? video.lag : coarseLag };
                }
              }
              const visual = video?.valid && video.score > 0.31 && video.margin > 0.14 ? video : void 0;
              const conflict = visual && audio?.valid && Math.abs(visual.lag * 100 - audio.ms) > 300;
              const ms = conflict ? void 0 : audio?.valid ? audio.ms : visual ? visual.lag * 100 : void 0;
              const timing = ms === void 0 ? void 0 : b.line.update(
                audio?.valid ? Math.min(...a2) / 50 : Math.min(...v2) / 10,
                ms,
                audio?.valid ? 20 : 110,
                (d.voteGap ?? 5e3) / 1e3
              );
              if (!timing) b.line.points = [];
              const useAudio = audio?.valid || !visual && d.mode !== "video";
              self.postMessage({
                generation: d.generation,
                request: d.request,
                epoch: d.epoch,
                watermarks: useAudio ? a2 : v2.map((t) => t * 5),
                activity: useAudio ? [r.audioAt, b.audioAt] : [r.motionAt, b.motionAt],
                id,
                audio,
                video,
                ms,
                conflict,
                ...timing
              });
            }
          self.postMessage({ request: d.request, cost: performance.now() - start });
          return;
        }
        if (!tracks.has(d.id))
          tracks.set(d.id, {
            a: new Track(),
            audioAt: -1,
            motionAt: -1,
            videoTick: -100,
            v: /* @__PURE__ */ new Map(),
            coarse: /* @__PURE__ */ new Map(),
            line: new Timeline()
          });
        const { a, v, coarse } = tracks.get(d.id);
        if (d.p) {
          if (d.t <= a.last) return;
          a.add(d.t, d.p);
          const channel = tracks.get(d.id);
          const hasSide = d.side.some((x) => Math.abs(x) > 25e-5);
          if (hasSide || d.p.some((x) => Math.abs(x) > 1e-5))
            channel.audioAt = d.t;
          if (hasSide) {
            channel.side ??= new Track();
            channel.side.add(d.t, d.side);
          } else if (channel.side && d.t - channel.side.last > 50)
            channel.side = void 0;
        }
        if (d.v) {
          const channel = tracks.get(d.id);
          const strength = Math.hypot(...d.v);
          if (strength > 0.58) channel.motionAt = d.t * 5;
          const existing = v.get(d.t);
          if (existing && Math.hypot(...existing) >= strength) return;
          channel.videoTick = d.t;
          v.set(d.t, d.v);
          const t = Math.floor(d.t / 2);
          const prev = v.get(t * 2 - 1), mid = v.get(t * 2), last = v.get(t * 2 + 1);
          if (!prev && !(mid && last)) coarse.set(t, d.v);
          else {
            const pooled = new Float32Array(d.v.length);
            let power = 0;
            for (let i = 0; i < pooled.length; i++) {
              const value = (prev?.[i] ?? 0) + (mid?.[i] ?? 0) + (last?.[i] ?? 0);
              pooled[i] = value;
              power += value * value;
            }
            const norm = Math.max(1, Math.sqrt(power));
            for (let i = 0; i < pooled.length; i++) pooled[i] /= norm;
            coarse.set(t, pooled);
          }
          if (coarse.size > 950) coarse.delete(coarse.keys().next().value);
          if (v.size > 1900) v.delete(v.keys().next().value);
        }
      };
    }
  });
  require_worker();
})();
