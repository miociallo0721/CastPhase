import { consensus } from "./consensus";
import { Track, estimate, search, Timeline, type Features } from "./dsp";
const tracks = new Map<
  number,
  { a: Track; side?: Track; v: Features; coarse: Features; line: Timeline }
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
  if (d.ref) {
    const start = performance.now(),
      r = tracks.get(d.ref);
    if (r)
      for (const [id, b] of tracks) {
        if (id === d.ref) continue;
        // The stereo difference removes a centered commentator independently
        // of language or speaking volume. Prefer it whenever it verifies.
        // Missing tracks must never repeatedly vote with an unchanged history.
        const audioFresh = Math.min(r.a.last, b.a.last) >= d.tick * 5 - 25;
        const visualFresh =
          Math.min(
            [...r.v.keys()].at(-1) ?? -100,
            [...b.v.keys()].at(-1) ?? -100,
          ) >=
          d.tick - 5;
        const side =
          audioFresh &&
          d.mode !== "video" &&
          r.side &&
          b.side &&
          r.side.last === r.a.last &&
          b.side.last === b.a.last
            ? estimate(r.side, b.side)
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
              : (verified ?? estimate(r.a, b.a));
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
            const mixed = estimate(x, y);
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
        const audio = best ? { ...best, method } : undefined;
        let video =
          !visualFresh || d.mode === "audio"
            ? undefined
            : search(
                r.v,
                b.v,
                Math.min(
                  [...r.v.keys()].at(-1) ?? 0,
                  [...b.v.keys()].at(-1) ?? 0,
                ),
                1800,
                45,
              );
        // Pool motion into a second grid for jittery or throttled tab captures.
        // Keep only observed motion, never interpolate through missing footage.
        if (
          visualFresh &&
          d.mode !== "audio" &&
          (!video?.valid || video.score <= 0.31 || video.margin <= 0.14)
        ) {
          const end = Math.min(
            [...r.coarse.keys()].at(-1) ?? 0,
            [...b.coarse.keys()].at(-1) ?? 0,
          );
          const slow = search(r.coarse, b.coarse, end, 900, 25);
          if (slow?.valid && slow.score > 0.31 && slow.margin > 0.14)
            video = { ...slow, lag: slow.lag * 2 };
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
                audio?.valid ? b.a.last / 50 : d.tick / 10,
                ms,
                audio?.valid ? 20 : 110,
              );
        if (!timing) b.line.points = [];
        self.postMessage({
          generation: d.generation,
          id,
          audio,
          video,
          ms,
          conflict,
          ...timing,
        });
      }
    self.postMessage({ cost: performance.now() - start });
    return;
  }
  if (!tracks.has(d.id))
    tracks.set(d.id, {
      a: new Track(),
      v: new Map(),
      coarse: new Map(),
      line: new Timeline(),
    });
  const { a, v, coarse } = tracks.get(d.id)!;
  if (d.p) {
    a.add(d.t, d.p);
    const channel = tracks.get(d.id)!;
    if (d.side.some((x: number) => Math.abs(x) > 0.00025)) {
      channel.side ??= new Track();
      channel.side.add(d.t, d.side);
    } else if (channel.side && d.t - channel.side.last > 50)
      channel.side = undefined;
  }
  if (d.v) {
    if (!v.has(d.t) || Math.hypot(...d.v) > Math.hypot(...v.get(d.t)!))
      v.set(d.t, d.v);
    const t = Math.floor(d.t / 2);
    const prev = coarse.get(t);
    if (!prev) coarse.set(t, d.v);
    else {
      const pooled = prev.map((value, i) => value + d.v[i]);
      const norm = Math.max(1, Math.hypot(...pooled));
      coarse.set(
        t,
        pooled.map((x) => x / norm),
      );
    }
    if (coarse.size > 950) coarse.delete(coarse.keys().next().value!);
    if (v.size > 1900) v.delete(v.keys().next().value!);
  }
};
