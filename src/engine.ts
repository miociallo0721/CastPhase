import { Correction } from "./correction";
import { Relay } from "./relay";
const correction = new Correction();
let masterVolume = 1;
let relay: Relay | undefined,
  videoError = "",
  policy = "manual";
function endViewer(reason = "") {
  relay?.close(reason);
  relay = undefined;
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
  s: Record<string, any>;
  stream: MediaStream;
  line: AudioWorkletNode;
  gain: GainNode;
  pan: StereoPannerNode;
  input: MediaStreamAudioSourceNode;
  video?: HTMLVideoElement;
  older?: Float32Array;
  previous?: Float32Array;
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
    const picture = relay?.playing ? relay.delay : 0;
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
    line.port.postMessage({ ms: s.target, mono: s.mono });
  }
}
function reset() {
  generation++;
  worker?.postMessage({ reset: true });
  for (const { s } of channels.values())
    Object.assign(s, {
      ms: null,
      stable: false,
      audio: null,
      video: null,
      conflict: false,
      drift: null,
    });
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
  worker = new Worker("worker.js");
  busy = false;
  worker.onerror = () => {
    log("Worker error");
    busy = false;
  };
  worker.onmessage = ({ data: d }) => {
    if ("cost" in d) {
      cost = d.cost;
      busy = false;
      return;
    }
    if (d.generation !== generation) return;
    const s = channels.get(d.id)?.s;
    if (!s || s.id === ref) return;
    if (!!s.stable !== !!d.stable)
      log(d.stable ? "Match confirmed" : "Match lost");
    Object.assign(s, { stable: false, drift: null }, d);
    if (d.stable) {
      s.signed = d.ms;
      if (relay?.playing) routeAll();
      if (!relay && channels.size === 2 && s.auto && !d.conflict)
        correction.consider(ref, d.id, d.ms);
    }
    // A previously leading feed can fall behind after a seek or ad break.
    if (d.stable && d.ms < 0 && s.base) {
      s.base = 0;
      routeAll();
    }
    if (d.stable && d.ms >= 0 && Math.abs(s.base - d.ms) > 1) {
      s.base = Math.abs(s.base - d.ms) < 12 ? 0.6 * s.base + 0.4 * d.ms : d.ms;
      routeAll();
    }
    s.history.push([d.ms ?? null, d.audio?.score ?? d.video?.score ?? null]);
    s.history.splice(0, Math.max(0, s.history.length - 120));
  };
  await ctx.resume();
}
function remove(id: number) {
  const c = channels.get(id);
  if (!c) return;
  releaseControls();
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
    reset();
    for (const { s } of channels.values()) s.base = 0;
  }
  if (!channels.size) {
    worker.terminate();
    meter.disconnect();
    master.disconnect();
    void ctx.close();
    mode = "audio";
    session = "";
    masterVolume = 1;
  } else routeAll();
}
async function add(d: any) {
  if (channels.has(d.id)) throw Error("Already connected");
  const mandatory = { chromeMediaSource: "tab", chromeMediaSourceId: d.token };
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory },
    video: d.visual
      ? {
          mandatory: {
            ...mandatory,
            maxWidth: d.hd ? 1280 : 640,
            maxHeight: d.hd ? 720 : 360,
            maxFrameRate: d.hd ? 25 : 5,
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
      signal: "pending",

      volume: 1,
      pan: 0,
      auto: true,
      base: 0,
      trim: 0,
      applied: 0,
      available: 0,
      history: [],
      crop: 10,
      gaps: 0,
    };
    const c: Channel = { s, input, line, gain, pan, stream };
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
    if (channels.size > 2 && (correction.allowed || correction.running)) {
      correction.cancel();
      policy = "manual";
    }
    line.port.onmessage = ({ data }) => {
      if (!channels.has(d.id)) return;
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
      Object.assign(s, metrics);
      s.wave = Array.from(p);
      worker.postMessage({ id: d.id, p, side, t: data.t }, [
        p.buffer,
        side.buffer,
      ]);
    };
    line.onprocessorerror = () => {
      log("Processor error");
      remove(d.id);
    };
    for (const t of stream.getTracks()) t.onended = () => remove(d.id);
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
  if (correction.running)
    void correction.poll().then((done) => {
      if (done) {
        log(correction.status.phase);
        reset();
      }
    });
  for (const c of channels.values()) {
    const { video: v, s } = c;
    if (!v || v.readyState < 2) continue;
    const k = s.crop / 100,
      w = v.videoWidth,
      h = v.videoHeight;
    g.drawImage(v, k * w, k * h, w * (1 - 2 * k), h * (1 - 2 * k), 0, 0, 16, 9);
    const pixels = g.getImageData(0, 0, 16, 9).data;
    const curr = Float32Array.from(
      { length: 144 },
      (_, i) => pixels[i * 4 + 1],
    );
    const dark = !pixels.some((n, i) => i % 4 !== 3 && n >= 14);
    if (!dark) s.visibleAt = ctx.currentTime;
    s.signal =
      dark && ctx.currentTime - (s.visibleAt ?? 0) > 2
        ? "black"
        : dark
          ? "pending"
          : "visible";
    if (s.id === ref && relay && s.signal === "black") endViewer("black");
    if (c.previous) {
      const delta = curr.map((x, i) => x - (c.older ?? c.previous!)[i]),
        norm = Math.hypot(...delta);
      if (norm > 35) s.lastMotion = ctx.currentTime;
      s.motion = ctx.currentTime - (s.lastMotion ?? -5) < 2;
      worker.postMessage({
        id: s.id,
        t: Math.round(ctx.currentTime * 5),
        v: delta.map((x) => x / Math.max(60, norm)),
      });
    }
    c.older = c.previous;
    c.previous = curr;
  }
  if (
    !busy &&
    channels.size > 1 &&
    performance.now() - last > Math.max(850, cost * 5)
  ) {
    busy = true;
    last = performance.now();
    worker.postMessage({ ref, mode, generation });
  }
}, 200);
async function command(d: any) {
  const s = channels.get(d.id)?.s;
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
      if (pending) reset();
    } else if (!relay && !correction.running && channels.size === 2) {
      correction.cancel();
      policy = "auto";
      correction.allowed = true;
    }
  }
  if (d.cmd === "endViewer") endViewer();
  if (["probe", "seek", "pause", "slow", "auto", "viewer"].includes(d.cmd)) {
    if (!s || s.id === ref || correction.running || relay)
      throw Error("Unavailable");
    const lag = -s.ms;
    if (
      d.cmd !== "probe" &&
      (!s.stable ||
        s.conflict ||
        !Number.isFinite(lag) ||
        lag <= 0 ||
        lag > 180000)
    )
      throw Error("No confirmed lag");
    if (d.cmd === "viewer") {
      const c = channels.get(ref)!;
      if (
        !c.video ||
        !c.s.hd ||
        c.s.signal !== "visible" ||
        typeof VideoEncoder === "undefined"
      )
        throw Error("Video unavailable");
      correction.cancel();
      policy = "manual";
      videoError = "";
      relay = new Relay(session, c.video, lag, endViewer, routeAll);
    } else await correction.start(ref, d.id, Math.max(1, lag || 1), d.cmd);
  }
  if (d.cmd === "stop") for (const id of channels.keys()) remove(id);
  if (d.cmd === "remove") remove(d.id);
  if (d.cmd === "navigation" && s) {
    releaseControls();
    s.title = "Tab " + d.id;
    s.site = "";
    reset();
  }
  if (d.cmd === "reset" && channels.size) reset();
  if (d.cmd === "ref" && s) {
    releaseControls();
    ref = d.id;
    for (const c of channels.values()) c.s.base = c.s.trim = 0;
    reset();
  }
  if (
    d.cmd === "mode" &&
    channels.size &&
    ["audio", "video", "hybrid"].includes(d.value)
  ) {
    mode = d.value;
    reset();
  }
  if (d.cmd === "route" && ["mix", "monitor", "replace"].includes(d.value))
    route = d.value;
  if (d.cmd === "preset" && Array.isArray(d.values)) {
    for (const c of channels.values()) {
      const p = d.values.find((p: any) => p.site && p.site === c.s.site);
      if (!p) continue;
      for (const k of ["volume", "pan", "trim", "auto", "mono", "mute"])
        await command({ cmd: "set", key: k, id: c.s.id, value: p[k] });
    }
  }
  if (d.cmd === "set" && s) {
    if (d.key === "auto" && !d.value) {
      s.trim = Math.max(0, s.trim);
      if (correction.running || correction.allowed) {
        correction.cancel();
        policy = "manual";
        reset();
      }
    }
    const bounds: Record<string, number[]> = {
      volume: [0, 2],
      trim: [s.auto ? -180000 : 0, 180000],
      pan: [-1, 1],
      crop: [0, 40],
    };
    if (Object.hasOwn(bounds, d.key) && Number.isFinite(d.value)) {
      const [a, b] = bounds[d.key];
      if (d.key === "crop") reset();
      s[d.key] = Math.min(b, Math.max(a, d.value));
    }
    if (["solo", "mute", "auto", "mono", "normalize"].includes(d.key))
      s[d.key] = !!d.value;
  }
  if (d.cmd !== "get") routeAll();
  return {
    ...output(),
    masterVolume,
    correction: correction.status,
    policy: correction.suspended ? "manual" : policy,
    videoError,
    viewer: relay
      ? { ...relay.stats, playing: relay.playing, delay: relay.delay }
      : null,
    session,
    mode,
    route,
    ref,
    sources: Array.from(channels.values(), (c) => c.s),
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
