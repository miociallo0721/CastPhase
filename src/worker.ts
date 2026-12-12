import { Track, estimate, search, Timeline, type Features } from "./dsp";
const tracks = new Map<
  number,
  { a: Track; side?: Track; v: Features; line: Timeline }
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
        const side =
          d.mode !== "video" &&
          r.side &&
          b.side &&
          r.side.last === r.a.last &&
          b.side.last === b.a.last
            ? estimate(r.side, b.side)
            : undefined;
        const match =
          d.mode === "video"
            ? undefined
            : side?.valid
              ? side
              : estimate(r.a, b.a);
        const audio = match
          ? { ...match, method: side?.valid ? "side" : "masked" }
          : undefined;
        const video =
          d.mode === "audio"
            ? undefined
            : search(
                r.v,
                b.v,
                Math.min(
                  [...r.v.keys()].at(-1) ?? 0,
                  [...b.v.keys()].at(-1) ?? 0,
                ),
                900,
                25,
              );
        const visual =
          video?.valid && video.score > 0.31 && video.margin > 0.14;
        const conflict =
          visual && audio?.valid && Math.abs(video.lag * 200 - audio.ms) > 300;
        const ms = conflict
          ? undefined
          : audio?.valid
            ? audio.ms
            : visual
              ? video.lag * 200
              : undefined;
        const timing =
          ms === undefined
            ? undefined
            : b.line.update(b.a.last / 50, ms, audio?.valid ? 20 : 210);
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
    tracks.set(d.id, { a: new Track(), v: new Map(), line: new Timeline() });
  const { a, v } = tracks.get(d.id)!;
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
    v.set(d.t, d.v);
    if (v.size > 950) v.delete(v.keys().next().value!);
  }
};
