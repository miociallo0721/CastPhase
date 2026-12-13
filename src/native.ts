// Runs in Chrome's isolated world. Everything it uses must live inside this function.
export function controlPlayer(action: string, key: string, seconds: number) {
  type Job = {
    key: string;
    stop: () => void;
    phase: string;
    until: number;
    retainedMs?: number;
    recovery?: boolean;
  };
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
      ? {
          phase: job.phase,
          until: job.until,
          retainedMs: job.retainedMs,
          recovery: job.recovery,
        }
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
    ownedRate = 0,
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
    if (ownedRate && el.playbackRate === ownedRate) el.playbackRate = rate;
    ownedRate = 0;
    if (paused && el.paused && el.isConnected)
      el.play().catch(() => {
        state.phase = "resume";
      });
    paused = false;
  };
  let timer = 0,
    recoveryEnd = 0;
  let userChanged = false,
    seenSeek = false;
  const onSeeking = () => {
    if (seenSeek) userChanged = true;
    seenSeek = true;
    if (recoveryEnd) finish("interrupted");
  };
  const changed = () => {
    userChanged = true;
    if (recoveryEnd) finish("interrupted");
  };
  if (method === "seek") {
    el.addEventListener("pause", changed);
    el.addEventListener("ratechange", onRate);
  }
  function onRate() {
    if (el.playbackRate !== ownedRate) changed();
  }
  el.addEventListener("seeking", onSeeking);
  function finish(result: string) {
    if (!owned) return;
    owned = false;
    clearInterval(timer);
    el.removeEventListener("seeking", onSeeking);
    el.removeEventListener("pause", changed);
    el.removeEventListener("ratechange", onRate);
    state.stop = () => {};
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
      ownedRate = 0.95;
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
    if (
      recoveryEnd &&
      (el.paused ||
        el.seeking ||
        el.playbackRate !== ownedRate ||
        el.readyState < 2)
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
    state.retainedMs = Math.round(retained * 1000);
    // A seek stalls presentation while the player refills. Only auto alignment
    // may recover a bounded excess. Explicit rewind never changes the rate.
    const excess = retained - seconds;
    if (recoveryEnd) {
      if (elapsed < recoveryEnd && excess > 0.04) return;
    } else if (
      !userChanged &&
      action === "auto" &&
      method === "seek" &&
      rate === 1 &&
      el.playbackRate === rate &&
      !el.paused &&
      !el.seeking &&
      el.readyState >= 3 &&
      excess > 0.1 &&
      excess <= 0.6
    ) {
      try {
        el.playbackRate = 1.05;
        if (el.playbackRate === 1.05) {
          ownedRate = 1.05;
          state.recovery = true;
          recoveryEnd = elapsed + Math.min(11000, (excess - 0.04) * 20000);
          state.until = Date.now() + recoveryEnd - elapsed;
          return;
        }
      } catch {
        finish("noRate");
        return;
      }
    }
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
