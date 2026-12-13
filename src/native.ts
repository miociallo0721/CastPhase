// Runs in Chrome's isolated world. Everything it uses must live inside this function.
export function controlPlayer(action: string, key: string, seconds: number) {
  type Job = {
    key: string;
    stop: () => void;
    phase: string;
    until: number;
    retainedMs?: number;
    errorMs?: number;
    measurement?: "within" | "over" | "under" | "caught" | "external";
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
          errorMs: job.errorMs,
          measurement: job.measurement,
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
    seenSeek = false,
    ownPause = method === "pause";
  function changed() {
    userChanged = true;
    paused = false;
    state.measurement = "external";
    finish("interrupted");
  }
  function onSeeking() {
    if (
      method === "seek" &&
      !seenSeek &&
      !recoveryEnd &&
      Math.abs(el.currentTime - target) < 0.3
    ) {
      seenSeek = true;
      return;
    }
    // A live edge jump can also be an external seek. Do not fight either.
    if (
      method === "seek" &&
      el.currentTime >=
        start +
          ((performance.now() - begun) / 1000) * rate -
          seconds * rate * 0.55
    ) {
      state.measurement = "caught";
      finish("caught");
    } else changed();
  }
  function onPause() {
    if (ownPause) {
      ownPause = false;
      return;
    }
    changed();
  }
  function onRate() {
    if (el.playbackRate !== (ownedRate || rate)) changed();
  }
  function onPlay() {
    if (paused) changed();
  }
  function lost() {
    paused = false;
    finish("lost");
  }
  const handlers = {
    seeking: onSeeking,
    pause: onPause,
    ratechange: onRate,
    play: onPlay,
    emptied: lost,
    ended: lost,
  };
  for (const [name, handler] of Object.entries(handlers))
    el.addEventListener(name, handler);
  window.addEventListener?.("pagehide", lost);
  function finish(result: string) {
    if (!owned) return;
    owned = false;
    clearInterval(timer);
    for (const [name, handler] of Object.entries(handlers))
      el.removeEventListener(name, handler);
    window.removeEventListener?.("pagehide", lost);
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
    if (elapsed > duration + 18500) {
      finish("timeout");
      return;
    }
    if (!el.isConnected || el.ended) {
      finish("lost");
      return;
    }
    if (el.playbackRate !== (ownedRate || rate) || (!paused && el.paused)) {
      changed();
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
    if (el.seeking || el.readyState < 2) {
      if (elapsed >= duration + 6000) finish("timeout");
      return;
    }
    const retained = (start + (elapsed / 1000) * rate - el.currentTime) / rate;
    state.retainedMs = Math.round(retained * 1000);
    // A seek stalls presentation while the player refills. Only auto alignment
    // may recover a bounded excess. Explicit rewind never changes the rate.
    const excess = retained - seconds;
    state.errorMs = Math.round(excess * 1000);
    state.measurement =
      retained < seconds * 0.55
        ? "caught"
        : excess > 0.08
          ? "over"
          : excess < -0.08
            ? "under"
            : "within";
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
