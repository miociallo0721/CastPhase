// Runs in Chrome's isolated world. Everything it uses must live inside this function.
export function controlPlayer(action: string, key: string, seconds: number) {
  type Job = { key: string; stop: () => void; phase: string; until: number };
  const world = globalThis as typeof globalThis & { castPhaseTask?: Job };
  const job = world.castPhaseTask;
  if (action === "cancel") {
    if (job?.key === key) {
      job.stop();
      delete world.castPhaseTask;
    }
    return { phase: "idle" };
  }
  if (action === "poll")
    return job?.key === key
      ? { phase: job.phase, until: job.until }
      : { phase: "lost" };
  const media = Array.from(
    document.querySelectorAll<HTMLMediaElement>("video,audio"),
  ).filter((e) => !e.paused && !e.ended && e.readyState >= 2);
  const videos = media.filter((e) => e.tagName === "VIDEO");
  const candidates = videos.length ? videos : media;
  if (candidates.length !== 1)
    return { phase: candidates.length ? "ambiguous" : "missing" };
  const el = candidates[0],
    rate = el.playbackRate,
    start = el.currentTime;
  const ranges = Array.from({ length: el.seekable.length }, (_, i) => [
    el.seekable.start(i),
    el.seekable.end(i),
  ]);
  const target = start - seconds * rate;
  const seekable = ranges.some(([a, b]) => a <= target && target <= b);
  const caps = {
    seekable,
    rate,
    rewind: ranges.reduce(
      (n, [a, b]) => (a <= start && b >= start ? Math.max(n, start - a) : n),
      0,
    ),
    encrypted: !!(el as HTMLVideoElement).mediaKeys,
  };
  if (action === "probe") return { phase: "ready", ...caps };
  if (
    !Number.isFinite(seconds) ||
    seconds <= 0 ||
    seconds > 180 ||
    rate <= 0 ||
    el.seeking
  )
    return { phase: "unavailable", ...caps };
  if (job && ["pause", "slow", "seek", "verify"].includes(job.phase))
    return { phase: "busy", ...caps };
  const method =
    action === "auto"
      ? seconds <= 0.65 && rate === 1
        ? "slow"
        : seekable
          ? "seek"
          : "pause"
      : action;
  if (method === "seek" && !seekable) return { phase: "noDvr", ...caps };
  if (method === "slow" && (seconds > 1 || rate !== 1))
    return { phase: "noRate", ...caps };
  const duration =
    method === "slow"
      ? seconds * 20000
      : method === "pause"
        ? seconds * 1000
        : 0;
  let owned = true,
    changedRate = false,
    paused = false;
  const begun = performance.now();
  const state: Job = {
    key,
    phase: method,
    until: Date.now() + duration,
    stop: () => finish("cancelled"),
  };
  world.castPhaseTask = state;
  const restore = () => {
    if (changedRate && el.playbackRate === 0.95) el.playbackRate = rate;
    changedRate = false;
    if (paused && el.paused && el.isConnected)
      el.play().catch(() => {
        state.phase = "resume";
      });
    paused = false;
  };
  let timer = 0;
  function finish(result: string) {
    if (!owned) return;
    owned = false;
    clearInterval(timer);
    state.phase = result;
    restore();
  }
  try {
    if (method === "seek") el.currentTime = target;
    else if (method === "pause") {
      el.pause();
      paused = true;
    } else if (method === "slow") {
      el.playbackRate = 0.95;
      changedRate = true;
    } else {
      finish("unavailable");
      return { phase: state.phase };
    }
  } catch {
    finish("unavailable");
    return { phase: state.phase, ...caps };
  }
  timer = window.setInterval(() => {
    const elapsed = performance.now() - begun;
    if (!el.isConnected || el.ended) {
      finish("lost");
      return;
    }
    if (state.phase === "pause" && !el.paused) {
      finish("interrupted");
      return;
    }
    if (
      state.phase === "slow" &&
      (el.paused || el.playbackRate !== 0.95 || el.seeking)
    ) {
      finish("interrupted");
      return;
    }
    if (elapsed >= duration && state.phase !== "verify") {
      state.phase = "verify";
      restore();
    }
    if (elapsed < duration + 2100) return;
    if (el.seeking && elapsed < duration + 6000) return;
    const retained = (start + (elapsed / 1000) * rate - el.currentTime) / rate;
    finish(
      el.paused || el.seeking
        ? "interrupted"
        : retained < seconds * 0.55
          ? "caught"
          : "done",
    );
  }, 100);
  return { phase: method, until: state.until, ...caps };
}
