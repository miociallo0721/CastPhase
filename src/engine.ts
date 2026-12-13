import { edit, forgetBaseline, type Timing } from "./timing";
import { Continuity } from "./continuity";
import { profiles, maxSources, mediaBudget } from "./video";
let badge = "",
  tick = 0,
  workerStarted = 0;
import {
  evidenceLimit,
  sessionHealth,
  type Health,
  type Reading,
} from "./health";
import { current, verify, cadence } from "./evidence";
let health: Health = "idle",
  request = 0,
  epoch = 0,
  revision = 0,
  rotation = 0,
  splitUntil = 0,
  cycleCost = 0,
  voteGap = 5000;
let active = { generation: 0, request: 0, epoch: 0 };
const clock = () => Math.floor((ctx?.currentTime ?? 0) * 50);
function pictureDelay() {
  return relay?.playing ? relay.stats.measured : 0;
}
function stalledPicture() {
  return !!relay?.playing && relay.holdAudio;
}
let pictureHeld = false;
function notify() {
  const hold = !!relay?.holdAudio;
  if (hold !== pictureHeld) {
    pictureHeld = hold;
    routeAll();
  }
  const now = Date.now();
  correction.expire(now);
  const sources = Array.from(channels.values(), (c) => c.s);
  // Wait for the worklet acknowledgement even if the native seek finished.
  // A fresh, stable measurement can outlive the 50 ms crossfade.
  if (
    correction.verifying &&
    ctx.state === "running" &&
    !channels.get(ref)?.s.interrupted
  ) {
    for (const s of sources)
      if (
        s.id !== ref &&
        s.stable &&
        !s.interrupted &&
        !s.conflict &&
        s.ms != null &&
        now - s.confirmedAt <= 3000
      ) {
        correction.observe(
          s.id,
          s.ms,
          s.applied - (s.auto ? s.trim : 0),
          !s.fading && Math.abs(s.target - s.applied) <= 1,
          s.audio?.valid ? 80 : 150,
        );
      }
  }
  const snapshot = sessionHealth(sources, {
    now,
    ref,
    picture: pictureDelay(),
    running:
      !stalledPicture() &&
      ctx?.state === "running" &&
      (!busy || now - workerStarted <= 3000),
    correcting: correction.running,
    verifying:
      correction.verifying ||
      (!!relay?.playing &&
        now - relay.displayedSince < 5500 &&
        sources.some(
          (s) =>
            s.id !== ref && s.auto && s.confirmedAt < relay!.displayedSince,
        )),
    attention: !!videoError || correction.suspended,
    loading: !!relay && !relay.playing,
    videoOnly: mode === "video",
    clock: clock(),
  });
  sources.forEach((s, i) => {
    Object.assign(s, snapshot.states[i]);
    if (s.condition !== "locked" && s.condition !== "grace")
      s.recentLock = false;
  });
  const next = (health = snapshot.health);
  relay?.reportHealth(next);
  if (next !== badge) {
    badge = next;
    void chrome.runtime.sendMessage({ to: "badge", state: next }).catch(() => {
      badge = "retry";
    });
  }
}
import { Correction } from "./correction";
import { Relay, requiredDelay } from "./relay";
const correction = new Correction();
let masterVolume = 1;
let relay: Relay | undefined,
  videoError = "",
  policy = "manual";
function endViewer(reason = "") {
  relay?.close(reason);
  relay = undefined;
  pictureHeld = false;
  videoError = reason;
  routeAll();
}
function releaseControls() {
  correction.cancel();
  policy = "manual";
  if (relay) endViewer();
  videoError = "";
}

type Channel = {
  continuity: Continuity;
  s: Reading & Record<string, any>;
  stream: MediaStream;
  line: AudioWorkletNode;
  gain: GainNode;
  pan: StereoPannerNode;
  input: MediaStreamAudioSourceNode;
  video?: HTMLVideoElement;
  older?: Float32Array;
  previous?: Float32Array;
  settledSince?: number;
  lastResize?: number;
  wave?: Float32Array;
};
const channels = new Map<number, Channel>(),
  events: string[] = [];
let generation = 0,
  meter: AnalyserNode;
const bins = new Uint8Array(128),
  samples = new Float32Array(256);
function output() {
  if (!channels.size) return {};
  meter.getByteFrequencyData(bins);
  meter.getFloatTimeDomainData(samples);
  return {
    spectrum: Array.from(bins),
    outPeak: Math.max(...samples.map(Math.abs)),
  };
}
let ctx: AudioContext,
  worker: Worker,
  master: DynamicsCompressorNode,
  ref = 0,
  busy = false,
  cost = 0,
  mode = "audio",
  session = "",
  route = "mix",
  last = 0;
function log(message: string) {
  events.unshift(new Date().toLocaleTimeString() + " " + message);
  events.splice(40);
}
function routeAll() {
  const solo = [...channels.values()].some((c) => c.s.solo);
  for (const { s, gain, pan, line } of channels.values()) {
    const audible =
      !pictureHeld &&
      !s.mute &&
      (solo
        ? s.solo
        : route === "mix" || (route === "monitor") === (s.id === ref));
    gain.gain.setTargetAtTime(
      audible
        ? masterVolume * s.volume * (s.normalize ? (s.factor ?? 1) : 1)
        : 0,
      ctx.currentTime,
      0.015,
    );
    pan.pan.setTargetAtTime(s.pan, ctx.currentTime, 0.015);
    const picture = relay?.outputDelay ?? 0;
    s.target =
      s.id === ref
        ? picture
        : Math.min(
            180000,
            Math.max(
              0,
              (s.auto ? (picture ? picture + s.signed : s.base) : 0) + s.trim,
            ),
          );
    line.port.postMessage({
      ms: s.target,
      mono: s.mono,
      voice: s.voice,
      bed: s.bed,
    });
  }
}
function reset(moved = false, changedSource = false) {
  generation++;
  epoch++;
  worker?.postMessage({ reset: true });
  for (const c of channels.values()) {
    if (changedSource) {
      forgetBaseline(c.s);
      c.settledSince = undefined;
    }
    c.older = c.previous = undefined;
    // Deliberate timeline moves invalidate the old position, even if the delay
    // line is still holding audio. Require fresh matching before a new lock.
    if (moved) {
      c.continuity = new Continuity();
      c.s.confirmedAt = 0;
    } else c.continuity.clearEvidence();
    Object.assign(c.s, {
      check: c.s.check?.pending ? { pending: false, at: Date.now() } : null,
      startedAt: Date.now(),
      ms: null,
      stable: false,
      recentLock: false,
      activityAt: 0,
      evidenceLimit: 5500,
      audio: null,
      video: null,
      conflict: false,
      drift: null,
    });
  }
  log("Analyzing");
}
async function init() {
  session = crypto.randomUUID();
  ctx = new AudioContext({ sampleRate: 48000 });
  await ctx.audioWorklet.addModule("processor.js");
  master = ctx.createDynamicsCompressor();
  master.threshold.value = -2;
  master.knee.value = 0;
  master.ratio.value = 20;
  master.attack.value = 0.002;
  meter = ctx.createAnalyser();
  meter.fftSize = 256;
  master.connect(meter).connect(ctx.destination);
  runWorker();
  await ctx.resume();
}
function runWorker() {
  worker = new Worker("worker.js");
  busy = false;
  const instance = worker;
  worker.onerror = () => {
    if (instance !== worker) return;
    log("Worker error");
    busy = true;
    workerStarted = 0;
  };
  worker.onmessage = ({ data: d }) => {
    if (instance !== worker || !busy || d.request !== active.request) return;
    if ("cost" in d) {
      cost = d.cost;
      if (channels.size > 2) {
        if (
          cost > 1800 ||
          (Date.now() < splitUntil && cost * (channels.size - 1) > 1800)
        )
          splitUntil = Date.now() + 30000;
        cycleCost = Math.max(cost, cycleCost * 0.92);
      }
      busy = false;
      if (
        relay &&
        current(
          active,
          { generation, epoch, request },
          Date.now() - workerStarted,
        )
      ) {
        const rows = Array.from(channels.values(), (c) => c.s).filter(
          (s) => s.id !== ref,
        );
        if (!rows.some((s) => s.check?.pending)) {
          relay.follow(requiredDelay(rows, request));
          notify();
        }
      }
      return;
    }
    if (!current(d, { generation, request, epoch }, Date.now() - workerStarted))
      return;
    const c = channels.get(d.id);
    if (!c || c.s.id === ref || c.s.request === d.request) return;
    const { s, continuity } = c;
    const now = Date.now();
    if (correction.running || s.interrupted || channels.get(ref)?.s.interrupted)
      return;
    if (ctx.state !== "running") return;
    if (d.watermarks?.some((t: number) => clock() - t > 150)) {
      s.stable = false;
      s.recentLock = false;
      s.ms = null;
      s.audio = s.video = null;
      continuity.clearEvidence();
      return;
    }
    if (s.check?.pending) {
      if (!d.stable || d.conflict) s.stable = false;
      if (
        !stalledPicture() &&
        verify(d, s.check, now, clock()) &&
        !s.fading &&
        Math.abs(s.target - s.applied) <= 1
      ) {
        const residual =
          d.ms + pictureDelay() - s.applied + (s.auto ? s.trim : 0);
        if (Math.abs(residual) > (d.audio?.valid ? 80 : 150)) s.stable = false;
        s.check = {
          pending: false,
          residual,
          at: now,
          epoch,
          request,
          watermarks: d.watermarks,
        };
      }
      return;
    }
    if ([...channels.values()].some((c) => c.s.check?.pending)) return;
    s.recentLock = ["locked", "grace"].includes(s.condition) && !d.conflict;
    const valid = continuity.accept(
      now,
      d.stable && !d.conflict ? d.ms : undefined,
      !d.audio?.valid,
      voteGap,
    );
    d.stable = valid;
    d.drift = continuity.drift;
    if (!!s.stable !== !!d.stable)
      log(d.stable ? "Match confirmed" : "Match lost");
    Object.assign(s, { stable: false, drift: null }, d);
    if (d.stable) {
      // Bind freshness to this request, never extend an older confirmation in place.
      s.evidenceLimit =
        channels.size > 2 && now < splitUntil
          ? Math.min(12000, voteGap + Math.max(500, now - workerStarted))
          : 5500;
      s.confirmedAt =
        now - Math.max(0, clock() - Math.min(...d.watermarks)) * 20;
      s.signed = continuity.value!;
      s.base = Math.max(0, s.signed);
      routeAll();
      if (
        !relay &&
        channels.size === 2 &&
        s.auto &&
        !d.conflict &&
        Math.abs(d.ms - s.signed) <= 80
      )
        correction.consider(ref, d.id, s.signed);
    }
    notify();
    s.history.push([d.ms ?? null, d.audio?.score ?? d.video?.score ?? null]);
    s.history.splice(0, Math.max(0, s.history.length - 120));
  };
}
function remove(id: number) {
  const c = channels.get(id);
  if (!c) return;
  // A third commentary leaving does not change the picture clock.
  if (!relay || id === ref || channels.size <= 2) releaseControls();
  channels.delete(id);
  if (channels.size === 1) route = "mix";
  c.stream.getTracks().forEach((t) => t.stop());
  c.input.disconnect();
  c.line.port.postMessage({ stop: true });
  c.line.port.close();
  c.line.disconnect();
  c.gain.disconnect();
  c.pan.disconnect();
  if (c.video) c.video.srcObject = null;
  worker.postMessage({ drop: true, id });
  log("Disconnected");
  if (id === ref) {
    ref = channels.keys().next().value ?? 0;
    route = "mix";
    reset(true, true);
  }
  if (!channels.size) {
    worker.terminate();
    meter.disconnect();
    master.disconnect();
    void ctx.close();
    busy = false;
    cost = cycleCost = splitUntil = rotation = 0;
    tick = 0;
    generation++;
    epoch++;
    mode = "audio";
    acknowledgements.clear();
    session = "";
    masterVolume = 1;
  } else routeAll();
  notify();
}
async function add(d: any) {
  if (channels.has(d.id)) throw Error("Already connected");
  if (channels.size >= maxSources) throw Error("Source limit");
  const [maxW, maxH, fps]: readonly number[] = d.hd
    ? (profiles[d.quality as keyof typeof profiles] ?? profiles.source)
    : [640, 360, 10];
  let width: number = maxW,
    height: number = maxH;
  if (d.hd && d.viewport?.every((x: number) => Number.isFinite(x) && x > 0)) {
    const ratio = Math.min(1, width / d.viewport[0], height / d.viewport[1]);
    width = Math.max(2, Math.round((d.viewport[0] * ratio) / 2) * 2);
    height = Math.max(2, Math.round((d.viewport[1] * ratio) / 2) * 2);
  }
  const mandatory = { chromeMediaSource: "tab", chromeMediaSourceId: d.token };
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory },
    video: d.visual
      ? {
          mandatory: {
            ...mandatory,
            maxWidth: width,
            maxHeight: height,
            maxFrameRate: fps,
          },
        }
      : false,
  } as MediaStreamConstraints);
  try {
    if (!channels.size) await init();
    const input = ctx.createMediaStreamSource(stream),
      line = new AudioWorkletNode(ctx, "line", { outputChannelCount: [2] }),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner();
    input.connect(line).connect(gain).connect(pan).connect(master);
    const { sampleRate, channelCount } = stream
      .getAudioTracks()[0]
      .getSettings();
    const s: Channel["s"] = {
      id: d.id,
      title: d.title,
      site: d.site,
      sampleRate,
      channelCount,
      visual: d.visual,
      hd: !!d.hd,
      signed: 0,
      instance: crypto.randomUUID(),
      signal: "pending",

      volume: 1,
      voice: 1,
      bed: 1,
      startedAt: Date.now(),
      confirmedAt: 0,
      pan: 0,
      auto: true,
      base: 0,
      trim: 0,
      target: 0,
      applied: 0,
      available: 0,
      pages: 6,
      history: [],
      crop: 10,
      gaps: 0,
    };
    const c: Channel = {
      s,
      input,
      line,
      gain,
      pan,
      stream,
      continuity: new Continuity(),
    };
    if (d.visual) {
      const v = (c.video = document.createElement("video"));
      v.muted = true;
      v.srcObject = stream;
      v.play().catch(() => log("Video unavailable"));
    }
    channels.set(d.id, c);
    if (!ref) {
      ref = d.id;
      policy = d.control ? "auto" : "manual";
      correction.allowed = !!d.control;
      videoError = "";
    }
    if (channels.size === 2) route = "replace";
    if (
      channels.size > 2 &&
      (correction.allowed ||
        correction.running ||
        correction.verifying ||
        correction.suspended)
    ) {
      correction.cancel();
      policy = "manual";
    }
    line.port.onmessage = ({ data }) => {
      if (channels.get(d.id) !== c) return;
      const { p, side, ...metrics } = data;
      if (s.t && s.t + 1 !== data.t) {
        s.gaps++;
        reset();
      }
      if (s.normalize && data.rms > 0.003) {
        s.energy = 0.98 * (s.energy ?? 0.01) + 0.02 * data.rms ** 2;
        if (data.t % 25 === 0) {
          s.factor = Math.min(2, Math.max(0.4, 0.1 / Math.sqrt(s.energy)));
          routeAll();
        }
      }
      if (mode !== "video" && data.rms > 0.0001) s.activityAt = Date.now();
      Object.assign(s, metrics);
      if (mode === "video") {
        c.wave = p;
        return;
      }
      c.wave ??= new Float32Array(p.length);
      c.wave.set(p);
      worker.postMessage({ id: d.id, p, side, t: data.t }, [
        p.buffer,
        side.buffer,
      ]);
    };
    line.onprocessorerror = () => {
      log("Processor error");
      remove(d.id);
    };
    for (const t of stream.getTracks()) {
      t.onended = () => {
        if (channels.get(d.id) === c) remove(d.id);
      };
      t.onmute = t.onunmute = () => {
        if (channels.get(d.id) !== c) return;
        s.interrupted = stream.getAudioTracks().some((x) => x.muted);
        if (s.interrupted && correction.running) {
          releaseControls();
          reset(true);
          return;
        }
        log(s.interrupted ? "Input interrupted" : "Input changed");
        reset();
      };
    }
    routeAll();
    log("Connected");
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop());
    if (!channels.size) {
      worker?.terminate();
      void ctx?.close();
    }
    throw e;
  }
}
const canvas = document.createElement("canvas");
canvas.width = 16;
canvas.height = 9;
const g = canvas.getContext("2d", { willReadFrequently: true })!;
setInterval(() => {
  if (!channels.size) return;
  const now = Date.now();
  if (tick && now - tick > 4000) {
    log("Clock interruption");
    correction.cancel();
    policy = "manual";
    if (relay) endViewer("stalled");
    reset(true);
  }
  tick = now;
  if (ctx.state === "suspended") void ctx.resume().catch(() => {});
  if (busy && now - workerStarted > 12000) {
    worker.terminate();
    runWorker();
    reset();
    log("Analysis restarted");
  }
  for (const { s } of channels.values()) {
    if (s.check && s.check.pending === false && now - s.check.at > 30000)
      s.check = null;
    if (s.check?.pending && now - s.check.start > 12000) {
      s.stable = false;
      s.check = { pending: false, at: now };
    }
    if (
      s.stable &&
      (now - s.confirmedAt > evidenceLimit(s, channels.get(ref)?.s, now) ||
        (busy && now - workerStarted > 3000) ||
        ctx.state !== "running")
    )
      s.stable = false;
  }
  notify();
  if (correction.running)
    void correction.poll().then((done) => {
      if (done) {
        log(correction.status.phase);
        reset(true);
      }
    });
  // Allocate outside the render thread. Transfer at most one page per
  // source per tick, several seconds ahead of the write head.
  for (const c of channels.values()) {
    const { s, line } = c;
    const settled =
      health === "locked" ||
      health === "grace" ||
      (health === "manual" &&
        (s.id === ref || s.condition === "manual" || s.condition === "locked"));
    if (!settled) c.settledSince = undefined;
    else c.settledSince ??= now;
    if (now - (c.lastResize ?? 0) < 200) continue;
    const demand = Math.ceil(Math.max(s.applied, s.target) / 1000);
    const stable = c.settledSince != null && now - c.settledSince >= 30000;
    const keep = Math.min(
      181,
      stable
        ? s.id === ref
          ? demand + 6
          : Math.ceil((demand + 7) / 5) * 5 + 1
        : channels.size === 1
          ? 31
          : Math.max(31, Math.ceil(s.available) + 5),
    );
    if (s.pages < keep) {
      const page = new Float32Array(ctx.sampleRate * 2);
      line.port.postMessage({ page }, [page.buffer]);
      c.lastResize = now;
    } else if (stable && s.pages > keep) {
      line.port.postMessage({ keep });
      c.lastResize = now;
    }
  }
  const visualTick = Math.round(ctx.currentTime * 10);
  for (const c of channels.values()) {
    const { video: v, s } = c;
    if (!v) continue;
    if (v.readyState < 2) {
      s.signal = "pending";
      s.motion = false;
      continue;
    }
    if (mode === "audio" && now - (s.signalAt ?? 0) < (cost > 850 ? 800 : 400))
      continue;
    s.signalAt = now;
    s.resolution = [v.videoWidth, v.videoHeight];
    const k = s.crop / 100,
      w = v.videoWidth,
      h = v.videoHeight;
    g.drawImage(v, k * w, k * h, w * (1 - 2 * k), h * (1 - 2 * k), 0, 0, 16, 9);
    const pixels = g.getImageData(0, 0, 16, 9).data;
    const curr = Float32Array.from(
      { length: 144 },
      (_, i) =>
        pixels[i * 4] * 0.2126 +
        pixels[i * 4 + 1] * 0.7152 +
        pixels[i * 4 + 2] * 0.0722,
    );
    const dark = !pixels.some((n, i) => i % 4 !== 3 && n >= 14);
    if (!dark) s.visibleAt = ctx.currentTime;
    s.signal =
      dark && ctx.currentTime - (s.visibleAt ?? 0) > 2
        ? "black"
        : dark
          ? "pending"
          : "visible";
    if (s.id === ref && relay && s.hd && s.signal === "black")
      endViewer("black");
    if (mode !== "audio" && c.previous) {
      const delta = curr.map((x, i) => x - (c.older ?? c.previous!)[i]),
        norm = Math.hypot(...delta);
      if (norm > 35) {
        s.lastMotion = ctx.currentTime;
        s.activityAt = now;
      }
      s.motion = ctx.currentTime - (s.lastMotion ?? -5) < 2;
      worker.postMessage({
        id: s.id,
        t: visualTick,
        v: delta.map((x) => x / Math.max(60, norm)),
      });
    }
    c.older = c.previous;
    c.previous = curr;
  }
  const schedule = cadence(
    Math.max(cost, cycleCost),
    channels.size - 1,
    now < splitUntil,
  );
  if (
    !busy &&
    channels.size > 1 &&
    !correction.running &&
    performance.now() - last > schedule.period
  ) {
    voteGap = schedule.gap;
    busy = true;
    workerStarted = now;
    last = performance.now();
    const aux = [...channels.values()].filter((c) => c.s.id !== ref);
    const hints = Object.fromEntries(
      aux.filter((c) => c.s.confirmedAt).map((c) => [c.s.id, c.s.signed]),
    );
    active = { generation, epoch, request: ++request };
    // Bound analysis time when a full batch exceeds its validity budget.
    const only =
      now < splitUntil && aux.length > 1
        ? aux[rotation++ % aux.length].s.id
        : undefined;
    worker.postMessage({
      ref,
      mode,
      ...active,
      tick: visualTick,
      hints,
      only,
      voteGap,
    });
  }
}, 100);
const acknowledgements = new Map<string, number>();
async function command(d: any) {
  const s = channels.get(d.id)?.s;
  if (d.cmd === "set" && d.instance && s?.instance !== d.instance)
    throw Error("Stale source");
  if (
    d.cmd === "check" &&
    ((relay && !relay.playing) ||
      stalledPicture() ||
      [...channels.values()].some((c) => c.s.interrupted))
  ) {
    for (const { s } of channels.values())
      if (s.id !== ref) s.check = { pending: false, at: Date.now() };
    d = { cmd: "get" };
  }
  if (
    d.cmd === "check" &&
    channels.size > 1 &&
    !correction.running &&
    !correction.verifying
  ) {
    epoch++;
    worker.postMessage({ check: true });
    for (const { s } of channels.values())
      if (s.id !== ref)
        s.check = {
          pending: true,
          start: Date.now(),
          floor: clock(),
          request,
          generation,
          epoch,
        };
  }
  if (
    [
      "align",
      "preset",
      "viewer",
      "endViewer",
      "auto",
      "pause",
      "slow",
      "seek",
      "ref",
      "mode",
    ].includes(d.cmd) ||
    (d.cmd === "set" && ["auto", "trim"].includes(d.key))
  ) {
    for (const { s } of channels.values()) if (s.check) s.check = null;
  }
  if (d.cmd === "metadata" && s) {
    if (d.title) s.title = d.title;
    if (d.site) s.site = d.site;
  }
  if (d.cmd === "add") await add(d);
  if (d.cmd === "sink" && channels.size && typeof d.value === "string")
    await (
      ctx as AudioContext & { setSinkId: (s: string) => Promise<void> }
    ).setSinkId(d.value);
  if (d.cmd === "master" && Number.isFinite(d.value))
    masterVolume = Math.max(0, Math.min(1, d.value));
  if (d.cmd === "control") {
    if (!d.value) {
      const pending = correction.running;
      correction.cancel();
      policy = "manual";
      if (pending) reset(true);
    } else if (!relay && !correction.running && channels.size === 2) {
      correction.cancel();
      policy = "auto";
      correction.allowed = true;
    }
  }
  if (d.cmd === "endViewer") endViewer();
  if (["probe", "seek", "pause", "slow", "auto", "viewer"].includes(d.cmd)) {
    if (
      !s ||
      s.id === ref ||
      correction.running ||
      correction.verifying ||
      relay
    )
      throw Error("Unavailable");
    const lag = -(s.ms ?? NaN);
    if (
      d.cmd !== "probe" &&
      (!s.confirmed ||
        s.conflict ||
        !Number.isFinite(lag) ||
        lag <= 0 ||
        lag > 180000)
    )
      throw Error("No confirmed lag");
    if (d.cmd === "viewer") {
      const c = channels.get(ref)!;
      if (
        typeof VideoEncoder === "undefined" ||
        (c.s.hd && c.s.signal === "black")
      )
        throw Error("Video unavailable");
      correction.cancel();
      policy = "manual";
      videoError = "";
      relay = new Relay(
        "",
        c.s.hd ? c.video : undefined,
        lag,
        endViewer,
        routeAll,
      );
    } else await correction.start(ref, d.id, Math.max(1, lag || 1), d.cmd);
  }
  if (d.cmd === "stop") for (const id of channels.keys()) remove(id);
  if (d.cmd === "remove") remove(d.id);
  if (d.cmd === "navigation" && s) {
    releaseControls();
    s.interrupted = channels
      .get(s.id)!
      .stream.getAudioTracks()
      .some((t) => t.muted);
    s.title = "Tab " + d.id;
    s.site = "";
    s.instance = crypto.randomUUID();
    channels.get(s.id)!.line.port.postMessage({ flush: true });
    s.available = 0;
    reset(true, true);
  }
  if (d.cmd === "reset" && channels.size) {
    if (correction.running || correction.verifying || correction.suspended) {
      correction.cancel();
      policy = "manual";
    }
    reset(true);
  }
  if (d.cmd === "ref" && s && s.id !== ref) {
    releaseControls();
    ref = d.id;
    reset(true, true);
  }
  if (
    d.cmd === "mode" &&
    channels.size &&
    ["audio", "video", "hybrid"].includes(d.value) &&
    mode !== d.value
  ) {
    mode = d.value;
    reset(true);
  }
  if (d.cmd === "route" && ["mix", "monitor", "replace"].includes(d.value))
    route = d.value;
  if (d.cmd === "preset" && Array.isArray(d.values)) {
    if (
      d.version !== 2 ||
      ref !== d.ref ||
      d.instances?.length !== channels.size ||
      [...channels.values()].some((c) => !d.instances.includes(c.s.instance)) ||
      d.values.length > channels.size ||
      new Set(d.values.map((v: any) => v.instance)).size !== d.values.length ||
      d.values.some(
        (p: any) =>
          ![...channels.values()].some(
            (c) => c.s.instance === p.instance && p.site && p.site === c.s.site,
          ),
      )
    )
      throw Error("Preset mapping changed");
    if (["mix", "replace", "monitor"].includes(d.route)) route = d.route;
    if (Number.isFinite(d.masterVolume))
      masterVolume = Math.min(1, Math.max(0, d.masterVolume));
    if (["audio", "video", "hybrid"].includes(d.mode) && d.mode !== mode)
      await command({ cmd: "mode", value: d.mode });
    for (const c of channels.values()) {
      const p = d.values.find((p: any) => p.instance === c.s.instance);
      if (!p) continue;
      for (const k of [
        "volume",
        "voice",
        "bed",
        "pan",
        "auto",
        "trim",
        "mono",
        "solo",
        "mute",
        "normalize",
        "crop",
      ])
        if (p[k] != null)
          await command({ cmd: "set", key: k, id: c.s.id, value: p[k] });
    }
  }
  if (d.cmd === "align" && s) {
    if (
      s.id === ref ||
      s.instance !== d.instance ||
      typeof d.client !== "string" ||
      !Number.isSafeInteger(d.seq) ||
      !Number.isFinite(d.op?.value) ||
      !["absolute", "toggle", "delta", "reset"].includes(d.op.kind)
    )
      throw Error("Stale adjustment");
    if (d.seq > (acknowledgements.get(d.client) ?? 0)) {
      if (acknowledgements.size >= 128)
        acknowledgements.delete(acknowledgements.keys().next().value!);
      acknowledgements.set(d.client, d.seq);
      const data = {
        ...s,
        base: relay?.outputDelay ? s.signed + relay.outputDelay : s.base,
      } as Timing;
      edit(data, d.op);
      s.manualDelay = data.manualDelay;
      s.autoTrim = data.autoTrim;
      if (data.auto !== s.auto)
        await command({ cmd: "set", key: "auto", id: s.id, value: data.auto });
      s.trim = data.trim;
    }
  }
  if (d.cmd === "set" && s) {
    if (d.key === "auto" && !d.value) {
      s.trim = Math.max(0, s.trim);
      if (correction.running || correction.allowed || correction.verifying) {
        correction.cancel();
        policy = "manual";
        reset();
      }
    }
    const bounds: Record<string, number[]> = {
      volume: [0, 2],
      voice: [0, 2],
      bed: [0, 1],
      trim: [s.auto ? -180000 : 0, 180000],
      pan: [-1, 1],
      crop: [0, 40],
    };
    if (Object.hasOwn(bounds, d.key) && Number.isFinite(d.value)) {
      const [a, b] = bounds[d.key];
      if (d.key === "crop" && s.crop !== d.value) reset();
      s[d.key] = Math.min(b, Math.max(a, d.value));
    }
    if (["solo", "mute", "auto", "mono", "normalize"].includes(d.key))
      s[d.key] = !!d.value;
  }
  if (!["get", "metadata", "check"].includes(d.cmd)) routeAll();
  notify();
  return {
    ...(d.compact ? {} : output()),
    ack: acknowledgements.get(d.client),
    revision: ++revision,
    sessionHealth: health,
    generation,
    epoch,
    request,
    voteGap,
    maxSources,
    mediaBudgetMiB: mediaBudget / 1048576,
    ringMiB:
      Array.from(channels.values()).reduce(
        (n, c) => n + c.s.pages * 48000 * 8,
        0,
      ) / 1048576,
    highLoad: cost > 850 || Date.now() < splitUntil || channels.size >= 4,
    masterVolume,
    correction: correction.status,
    policy: correction.suspended ? "manual" : policy,
    videoError,
    viewer: relay
      ? {
          ...relay.stats,
          outputDelay: relay.outputDelay,
          key: relay.key,
          selecting: relay.selecting,
          playing: relay.playing,
          delay: relay.delay,
        }
      : null,
    session,
    mode,
    route,
    ref,
    sources: Array.from(channels.values(), ({ s, wave }) => {
      if (d.compact) return { ...s, history: undefined };
      return wave ? { ...s, wave: Array.from(wave) } : s;
    }),
    events,
    busy,
    cost,
    state: ctx?.state,
    rate: ctx?.sampleRate,
    latency: ctx?.outputLatency,
  };
}
let queue = Promise.resolve();
chrome.runtime.onMessage.addListener((d, s, reply) => {
  if (
    d?.to !== "engine" ||
    s.id !== chrome.runtime.id ||
    s.url !== chrome.runtime.getURL("background.js")
  )
    return;
  queue = queue
    .then(() => command(d))
    .then(reply, (e) => reply({ error: String(e) }));
  return true;
});
