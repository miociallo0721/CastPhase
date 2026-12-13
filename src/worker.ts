import { consensus, locateBed } from "./consensus";
import { Track, estimate, search, Timeline, type Features } from "./dsp";
const tracks = new Map<
  number,
  {
    audioAt: number;
    motionAt: number;
    videoTick: number;
    lastA?: number[];
    lastV?: number[];
    a: Track;
    side?: Track;
    v: Features;
    coarse: Features;
    line: Timeline;
  }
>();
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
    const start = performance.now(),
      r = tracks.get(d.ref);
    if (r)
      for (const [id, b] of tracks) {
        if (id === d.ref || (d.only && d.only !== id)) continue;
        const hint = d.hints?.[id];
        const a = [r.a.last, b.a.last],
          v = [r, b].map((t) => t.videoTick);
        const fresh = (w: number[], old?: number[]) =>
          w.every((n, i) => n > (old?.[i] ?? -1));

        // The stereo difference removes a centered commentator independently
        // of language or speaking volume. Prefer it whenever it verifies.
        // Missing tracks must never repeatedly vote with an unchanged history.
        const audioFresh =
          fresh(a, b.lastA) &&
          Math.min(...a) >= d.tick * 5 - 25 &&
          Math.min(r.audioAt, b.audioAt) >= d.tick * 5 - 50;
        const visualFresh =
          fresh(v, b.lastV) &&
          Math.min(...v) >= d.tick - 5 &&
          Math.min(r.motionAt, b.motionAt) >= d.tick * 5 - 50;
        if (audioFresh) b.lastA = a;
        if (visualFresh) b.lastV = v;
        const side =
          audioFresh &&
          d.mode !== "video" &&
          r.side &&
          b.side &&
          r.side.last === r.a.last &&
          b.side.last === b.a.last
            ? estimate(r.side, b.side, hint / 20 || undefined)
            : undefined;
        const verified =
          side && !side.valid && r.side && b.side
            ? consensus(r.side, b.side, side)
            : undefined;
        const match =
          !audioFresh || d.mode === "video"
            ? undefined
            : side?.valid
              ? side
              : (verified ?? estimate(r.a, b.a, hint / 20 || undefined));
        // One feed can be mono while only the other carries a centered presenter.
        let best = match,
          method = side?.valid || verified ? "side" : "masked";
        if (audioFresh && d.mode !== "video" && !best?.valid) {
          for (const [x, y] of [
            [r.side, b.a],
            [r.a, b.side],
          ]) {
            if (!x || !y || x.last !== r.a.last || y.last !== b.a.last)
              continue;
            const mixed = estimate(x, y, hint / 20 || undefined);
            if (mixed?.valid && mixed.peak > 0.35 && mixed.margin > 0.055) {
              best = mixed;
              method = "cross";
              break;
            }
          }
        }
        if (
          audioFresh &&
          d.mode !== "video" &&
          !best?.valid &&
          !r.side &&
          !b.side
        ) {
          // With no stereo difference, require continuous broadband texture on
          // both sides before trying the same short-window corroboration.
          if (match?.beds.every((x) => x.textured >= 80 && x.floor > 0.01)) {
            const local = consensus(r.a, b.a, match);
            if (local && local.shortWindows >= 24) {
              best = local;
              method = "broadband";
            }
          }
        }
        if (
          match &&
          !best?.valid &&
          match.background &&
          match.score > 0.07 &&
          match.beds.every((x) => x.textured >= 80) &&
          !r.side &&
          !b.side
        ) {
          const local = locateBed(r.a, b.a, match);
          if (local) {
            best = local;
            method = "bed-votes";
          }
        }
        const audio = best ? { ...best, method } : undefined;
        let video =
          !visualFresh || d.mode === "audio"
            ? undefined
            : search(
                r.v,
                b.v,
                Math.min(...v),
                1800,
                45,
                hint / 100 || undefined,
              );
        // Pool motion into a second grid for jittery or throttled tab captures.
        // Keep only observed motion, never interpolate through missing footage.
        if (
          visualFresh &&
          d.mode !== "audio" &&
          (!video?.valid || video.score <= 0.31 || video.margin <= 0.14)
        ) {
          const end = Math.floor(Math.min(...v) / 2);
          const slow = search(
            r.coarse,
            b.coarse,
            end,
            900,
            25,
            hint / 200 || undefined,
          );
          if (slow?.valid && slow.score > 0.31 && slow.margin > 0.14) {
            const coarseLag = slow.lag * 2;
            // Use the 100 ms bin only within the verified coarse peak.
            const refined =
              video?.valid &&
              video.margin > 0.14 &&
              Math.abs(video.lag - coarseLag) === 1;
            video = { ...slow, lag: refined ? video!.lag : coarseLag };
          }
        }
        const visual =
          video?.valid && video.score > 0.31 && video.margin > 0.14
            ? video
            : undefined;
        const conflict =
          visual && audio?.valid && Math.abs(visual.lag * 100 - audio.ms) > 300;
        const ms = conflict
          ? undefined
          : audio?.valid
            ? audio.ms
            : visual
              ? visual.lag * 100
              : undefined;
        const timing =
          ms === undefined
            ? undefined
            : b.line.update(
                audio?.valid ? Math.min(...a) / 50 : Math.min(...v) / 10,
                ms,
                audio?.valid ? 20 : 110,
                (d.voteGap ?? 5000) / 1000,
              );
        if (!timing) b.line.points = [];
        // Invalid audio measurements still belong to the audio clock. Using
        // a missing video timestamp here would hide the failed observation.
        const useAudio = audio?.valid || (!visual && d.mode !== "video");
        self.postMessage({
          generation: d.generation,
          request: d.request,
          epoch: d.epoch,
          watermarks: useAudio ? a : v.map((t) => t * 5),
          activity: useAudio
            ? [r.audioAt, b.audioAt]
            : [r.motionAt, b.motionAt],
          id,
          audio,
          video,
          ms,
          conflict,
          ...timing,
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
      v: new Map(),
      coarse: new Map(),
      line: new Timeline(),
    });
  const { a, v, coarse } = tracks.get(d.id)!;
  if (d.p) {
    if (d.t <= a.last) return;
    a.add(d.t, d.p);
    const channel = tracks.get(d.id)!;
    const hasSide = d.side.some((x: number) => Math.abs(x) > 0.00025);
    if (hasSide || d.p.some((x: number) => Math.abs(x) > 0.00001))
      channel.audioAt = d.t;
    if (hasSide) {
      channel.side ??= new Track();
      channel.side.add(d.t, d.side);
    } else if (channel.side && d.t - channel.side.last > 50)
      channel.side = undefined;
  }
  if (d.v) {
    const channel = tracks.get(d.id)!;
    const strength = Math.hypot(...d.v);
    if (strength > 0.58) channel.motionAt = d.t * 5;
    const existing = v.get(d.t);
    if (existing && Math.hypot(...existing) >= strength) return;
    channel.videoTick = d.t;
    v.set(d.t, d.v);
    // Adjacent 200 ms bins overlap by one observed tick. A transient
    // straddling the sampling boundary can still corroborate the fine lag.
    // Recompute from raw ticks so a duplicate does not vote twice.
    const t = Math.floor(d.t / 2);
    const prev = v.get(t * 2 - 1),
      mid = v.get(t * 2),
      last = v.get(t * 2 + 1);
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
    if (coarse.size > 950) coarse.delete(coarse.keys().next().value!);
    if (v.size > 1900) v.delete(v.keys().next().value!);
  }
};
