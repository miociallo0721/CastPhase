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

  // src/continuity.ts
  function condition(s, now, picture = 0) {
    if (s.interrupted || s.conflict) return "attention";
    if (!s.auto) return "manual";
    if (s.stable) {
      if (s.ms + picture < -80 || s.ms + picture > 18e4) return "attention";
      return Math.abs(s.target - s.applied) > 1 ? "matching" : "locked";
    }
    if (s.confirmedAt)
      return now - s.confirmedAt > 6e4 ? "attention" : "holding";
    return now - s.startedAt > 6e4 ? "attention" : "matching";
  }
  var Continuity;
  var init_continuity = __esm({
    "src/continuity.ts"() {
      "use strict";
      Continuity = class {
        value;
        last = 0;
        pending;
        repeats = 0;
        history = [];
        drift = null;
        clearEvidence() {
          this.pending = void 0;
          this.repeats = 0;
          this.history = [];
          this.drift = null;
        }
        accept(t, v, visual) {
          const tolerance = visual ? 110 : 22;
          if (v == null || !Number.isFinite(v) || Math.abs(v) > 18e4) {
            this.pending = void 0;
            this.repeats = 0;
            return false;
          }
          const jump = this.value != null && Math.abs(this.value - v) > (visual ? 300 : 180);
          if (jump) {
            if (this.pending == null || Math.abs(this.pending - v) > tolerance)
              this.repeats = 0;
            this.pending = v;
            if (++this.repeats < 4) return false;
            this.clearEvidence();
          }
          this.pending = void 0;
          this.repeats = 0;
          if (t - this.last > 5e3) this.clearEvidence();
          const h = this.history;
          h.push({ t, v });
          if (h.length > 24) h.shift();
          if (h.length >= 6 && !visual) {
            const slopes = [];
            for (let i = 0; i < h.length; i++)
              for (let j = i + 1; j < h.length; j++) {
                const dt = h[j].t - h[i].t;
                if (dt >= 3500) slopes.push(1e3 * (h[j].v - h[i].v) / dt);
              }
            if (slopes.length) {
              slopes.sort((a, b) => a - b);
              this.drift = slopes[slopes.length >> 1];
            }
          }
          const delta = v - (this.value ?? v);
          const advance = (this.drift ?? 0) * Math.min(2, (t - this.last) / 1e3);
          if (this.value == null || jump || Math.abs(delta) > tolerance || visual)
            this.value = v;
          else if (Math.abs(delta) > 1)
            this.value += delta * 0.45 + Math.max(-3, Math.min(3, advance)) * 0.55;
          this.last = t;
          return true;
        }
      };
    }
  });

  // src/video.ts
  function budget(width, height, fps, delay) {
    const bitrate = Math.min(
      45e6,
      Math.max(15e5, Math.round(width * height * fps * 0.079))
    );
    const expected = bitrate * (delay + 1e3) / 8e3;
    const ceiling = 384 * 1024 * 1024;
    return {
      bitrate,
      limit: Math.min(ceiling, Math.ceil(expected * 1.6 + 4194304)),
      frames: Math.ceil((delay + 2e3) * fps / 1e3) + 30,
      allowed: expected < ceiling * 0.9
    };
  }
  var profiles;
  var init_video = __esm({
    "src/video.ts"() {
      "use strict";
      profiles = {
        source: [3840, 2160, 60],
        hd: [1920, 1080, 60],
        economy: [1280, 720, 30]
      };
    }
  });

  // src/correction.ts
  var Correction;
  var init_correction = __esm({
    "src/correction.ts"() {
      "use strict";
      Correction = class {
        allowed = false;
        status = { phase: "idle" };
        key = "";
        tab = 0;
        active = false;
        next = 0;
        last = 0;
        attempts = 0;
        id = 0;
        get suspended() {
          return this.blocked;
        }
        blocked = false;
        checking = false;
        send(action, seconds = 0) {
          return chrome.runtime.sendMessage({
            to: "player",
            action,
            key: this.key,
            tab: this.tab,
            seconds
          });
        }
        get running() {
          return this.active;
        }
        cancel() {
          if (this.key) void this.send("cancel").catch(() => {
          });
          this.key = "";
          this.status = { phase: "idle" };
          this.allowed = this.active = this.blocked = this.checking = false;
          this.attempts = this.next = this.last = 0;
        }
        async start(tab, id, ms, action) {
          if (this.active || !Number.isFinite(ms) || ms <= 0 || ms > 18e4) return;
          this.tab = tab;
          this.id = id;
          const key = this.key = crypto.randomUUID();
          this.active = true;
          this.status = { phase: "checking" };
          this.last = Date.now();
          try {
            const response = await this.send(action, ms / 1e3);
            if (this.key !== key) {
              void chrome.runtime.sendMessage({ to: "player", action: "cancel", key, tab, seconds: 0 }).catch(() => {
              });
              return;
            }
            this.status = response;
            this.active = ["pause", "seek", "slow"].includes(response.phase);
            if (this.active) {
              this.attempts++;
              this.blocked = false;
            } else if (action !== "probe") this.blocked = true;
          } catch {
            if (this.key === key) this.fail("permission");
          }
        }
        fail(phase) {
          this.status = { ...this.status, phase };
          this.blocked = true;
          this.active = false;
        }
        async poll() {
          if (!this.active || this.checking || this.status.phase === "checking")
            return false;
          const key = this.key;
          this.checking = true;
          try {
            const result = await this.send("poll");
            if (this.key !== key) return false;
            this.status = { ...this.status, ...result };
            if (["pause", "seek", "slow", "verify"].includes(result.phase))
              return false;
            this.active = false;
            this.next = Date.now() + 6500;
            if (result.phase !== "done") this.blocked = true;
            return true;
          } catch {
            if (key === this.key) {
              this.fail("permission");
              return true;
            }
            return false;
          } finally {
            if (key === this.key) this.checking = false;
          }
        }
        consider(tab, id, ms) {
          if (this.active || !this.allowed || this.blocked || !Number.isFinite(ms))
            return;
          if (ms >= -80) {
            if (this.status.phase === "done") this.status = { phase: "idle" };
            if (Date.now() - this.last > 45e3) this.attempts = 0;
            return;
          }
          if (Date.now() < this.next) return;
          if (this.attempts >= 2 && this.id === id) {
            this.fail("caught");
            return;
          }
          void this.start(tab, id, -ms, "auto");
        }
      };
    }
  });

  // src/relay.ts
  var Relay;
  var init_relay = __esm({
    "src/relay.ts"() {
      "use strict";
      init_video();
      Relay = class {
        constructor(session, video, delay, end, ready) {
          this.video = video;
          this.delay = delay;
          this.end = end;
          this.channel = new BroadcastChannel("castphase-" + session);
          this.channel.onmessage = ({ data }) => {
            this.last = Date.now();
            if (data.type === "open" && !this.encoder) void this.start();
            if (data.type === "close") this.end(data.reason || "");
            if (data.type === "progress") {
              this.stats.queued = data.queued;
              this.stats.bytes = data.bytes;
              if (data.playing && !this.playing) {
                this.playing = true;
                ready();
              }
            }
          };
          this.timer = window.setInterval(() => {
            if (Date.now() - this.last > 8e3) this.end("timeout");
          }, 1e3);
        }
        video;
        delay;
        end;
        channel;
        encoder;
        timer = 0;
        last = Date.now();
        frames = 0;
        closed = false;
        playing = false;
        stats = {
          queued: 0,
          bytes: 0,
          skipped: 0,
          width: 0,
          height: 0,
          fps: 0,
          bitrate: 0,
          limit: 0,
          acceleration: ""
        };
        async start() {
          const width = this.stats.width = this.video.videoWidth & ~1, height = this.stats.height = this.video.videoHeight & ~1;
          const fps = this.stats.fps = Math.min(
            60,
            Math.max(
              1,
              Math.round(
                this.video.srcObject.getVideoTracks()[0].getSettings().frameRate || 30
              )
            )
          );
          const plan = budget(width, height, fps, this.delay);
          if (!plan.allowed) {
            this.end("memory");
            return;
          }
          this.stats.bitrate = plan.bitrate;
          this.stats.limit = plan.limit;
          try {
            const config = {
              codec: "vp8",
              width,
              height,
              framerate: fps,
              bitrate: plan.bitrate,
              latencyMode: "realtime",
              hardwareAcceleration: "prefer-hardware"
            };
            if (!(await VideoEncoder.isConfigSupported(config)).supported)
              config.hardwareAcceleration = "no-preference";
            if (this.closed) return;
            this.stats.acceleration = config.hardwareAcceleration;
            this.channel.postMessage({
              type: "config",
              width,
              height,
              delay: this.delay,
              ...plan,
              fps
            });
            this.encoder = new VideoEncoder({
              output: (chunk) => {
                if (this.closed) return;
                const bytes = new Uint8Array(chunk.byteLength);
                chunk.copyTo(bytes);
                this.channel.postMessage({
                  type: "frame",
                  key: chunk.type === "key",
                  timestamp: chunk.timestamp,
                  bytes
                });
              },
              error: () => this.end("codec")
            });
            this.encoder.configure(config);
            let previous = -1, produced = Date.now(), overload = 0;
            clearInterval(this.timer);
            this.timer = window.setInterval(
              () => {
                if (Date.now() - this.last > 6500) {
                  this.end("timeout");
                  return;
                }
                const encoder = this.encoder;
                if (Date.now() - produced > 5500) {
                  this.end("stalled");
                  return;
                }
                const count = this.video.getVideoPlaybackQuality().totalVideoFrames;
                if (count > 0 && count === previous) return;
                previous = count;
                if (encoder.encodeQueueSize > 3 || this.video.readyState < 2) {
                  this.stats.skipped++;
                  if (++overload > fps * 2) this.end("overload");
                  return;
                }
                try {
                  produced = Date.now();
                  overload = Math.max(0, overload - 1);
                  const frame = new VideoFrame(this.video, {
                    timestamp: Date.now() * 1e3
                  });
                  try {
                    encoder.encode(frame, {
                      keyFrame: this.frames++ % (fps * 2) === 0
                    });
                  } finally {
                    frame.close();
                  }
                } catch {
                  this.end("codec");
                }
              },
              Math.floor(1e3 / fps)
            );
          } catch {
            this.end("codec");
          }
        }
        close(reason) {
          if (this.closed) return;
          this.closed = true;
          clearInterval(this.timer);
          if (this.encoder?.state === "configured") this.encoder.close();
          this.channel.postMessage({ type: "ended", reason });
          this.channel.close();
        }
      };
    }
  });

  // src/engine.ts
  var require_engine = __commonJS({
    "src/engine.ts"() {
      init_continuity();
      init_video();
      init_correction();
      init_relay();
      var badge = "";
      var tick = 0;
      var workerStarted = 0;
      function notify() {
        const now = Date.now();
        const states = Array.from(channels.values(), ({ s }) => {
          s.condition = s.id === ref && !s.interrupted ? "reference" : condition(s, now, relay?.playing ? relay.delay : 0);
          return s.condition;
        });
        const next = !states.length ? "" : states.includes("attention") || videoError || correction.suspended ? "attention" : states.length === 1 ? "pair" : correction.running || relay && !relay.playing ? "matching" : states.includes("holding") ? "holding" : states.includes("matching") ? "matching" : states.includes("manual") ? "manual" : "locked";
        if (next !== badge) {
          badge = next;
          void chrome.runtime.sendMessage({ to: "badge", state: next }).catch(() => {
            badge = "retry";
          });
        }
      }
      var correction = new Correction();
      var masterVolume = 1;
      var relay;
      var videoError = "";
      var policy = "manual";
      function endViewer(reason = "") {
        relay?.close(reason);
        relay = void 0;
        videoError = reason;
        routeAll();
      }
      function releaseControls() {
        correction.cancel();
        policy = "manual";
        if (relay) endViewer();
        videoError = "";
      }
      var channels = /* @__PURE__ */ new Map();
      var events = [];
      var generation = 0;
      var meter;
      var bins = new Uint8Array(128);
      var samples = new Float32Array(256);
      function output() {
        if (!channels.size) return {};
        meter.getByteFrequencyData(bins);
        meter.getFloatTimeDomainData(samples);
        return {
          spectrum: Array.from(bins),
          outPeak: Math.max(...samples.map(Math.abs))
        };
      }
      var ctx;
      var worker;
      var master;
      var ref = 0;
      var busy = false;
      var cost = 0;
      var mode = "audio";
      var session = "";
      var route = "mix";
      var last = 0;
      function log(message) {
        events.unshift((/* @__PURE__ */ new Date()).toLocaleTimeString() + " " + message);
        events.splice(40);
      }
      function routeAll() {
        const solo = [...channels.values()].some((c) => c.s.solo);
        for (const { s, gain, pan, line } of channels.values()) {
          const audible = !s.mute && (solo ? s.solo : route === "mix" || route === "monitor" === (s.id === ref));
          gain.gain.setTargetAtTime(
            audible ? masterVolume * s.volume * (s.normalize ? s.factor ?? 1 : 1) : 0,
            ctx.currentTime,
            0.015
          );
          pan.pan.setTargetAtTime(s.pan, ctx.currentTime, 0.015);
          const picture = relay?.playing ? relay.delay : 0;
          s.target = s.id === ref ? picture : Math.min(
            18e4,
            Math.max(
              0,
              (s.auto ? picture ? picture + s.signed : s.base : 0) + s.trim
            )
          );
          line.port.postMessage({
            ms: s.target,
            mono: s.mono,
            voice: s.voice,
            bed: s.bed
          });
        }
      }
      function reset(moved = false) {
        generation++;
        worker?.postMessage({ reset: true });
        for (const c of channels.values()) {
          c.older = c.previous = void 0;
          if (moved) {
            c.continuity = new Continuity();
            c.s.confirmedAt = 0;
          } else c.continuity.clearEvidence();
          Object.assign(c.s, {
            check: null,
            startedAt: Date.now(),
            ms: null,
            stable: false,
            audio: null,
            video: null,
            conflict: false,
            drift: null
          });
        }
        log("Analyzing");
      }
      async function init() {
        session = crypto.randomUUID();
        ctx = new AudioContext({ sampleRate: 48e3 });
        await ctx.audioWorklet.addModule("processor.js");
        master = ctx.createDynamicsCompressor();
        master.threshold.value = -2;
        master.knee.value = 0;
        master.ratio.value = 20;
        master.attack.value = 2e-3;
        meter = ctx.createAnalyser();
        meter.fftSize = 256;
        master.connect(meter).connect(ctx.destination);
        runWorker();
        await ctx.resume();
      }
      function runWorker() {
        worker = new Worker("worker.js");
        busy = false;
        worker.onerror = () => {
          log("Worker error");
          busy = true;
          workerStarted = 0;
        };
        worker.onmessage = ({ data: d }) => {
          if ("cost" in d) {
            cost = d.cost;
            busy = false;
            return;
          }
          if (d.generation !== generation || Date.now() - workerStarted > 3e3)
            return;
          const c = channels.get(d.id);
          if (!c || c.s.id === ref) return;
          const { s, continuity } = c;
          const now = Date.now();
          if (correction.running || s.interrupted || channels.get(ref)?.s.interrupted)
            return;
          if (s.check?.pending) {
            if (d.stable && now - s.check.start >= (d.audio?.valid ? 3e3 : 5e3)) {
              const residual = d.ms + (relay?.playing ? relay.delay : 0) - s.applied;
              s.check = { pending: false, residual, at: now };
            }
            return;
          }
          const valid = continuity.accept(
            now,
            d.stable && !d.conflict ? d.ms : void 0,
            !d.audio?.valid
          );
          d.stable = valid;
          d.drift = continuity.drift;
          if (!!s.stable !== !!d.stable)
            log(d.stable ? "Match confirmed" : "Match lost");
          Object.assign(s, { stable: false, drift: null }, d);
          if (d.stable) {
            s.confirmedAt = now;
            s.signed = continuity.value;
            s.base = Math.max(0, s.signed);
            routeAll();
            if (!relay && channels.size === 2 && s.auto && !d.conflict)
              correction.consider(ref, d.id, s.signed);
          }
          notify();
          s.history.push([d.ms ?? null, d.audio?.score ?? d.video?.score ?? null]);
          s.history.splice(0, Math.max(0, s.history.length - 120));
        };
      }
      function remove(id) {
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
          for (const c2 of channels.values()) {
            c2.s.base = c2.s.signed = c2.s.confirmedAt = 0;
            c2.continuity = new Continuity();
          }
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
        notify();
      }
      async function add(d) {
        if (channels.has(d.id)) throw Error("Already connected");
        const [maxW, maxH, fps] = d.hd ? profiles[d.quality] ?? profiles.source : [640, 360, 10];
        let width = maxW, height = maxH;
        if (d.hd && d.viewport?.every((x) => Number.isFinite(x) && x > 0)) {
          const ratio = Math.min(1, width / d.viewport[0], height / d.viewport[1]);
          width = Math.max(2, Math.round(d.viewport[0] * ratio / 2) * 2);
          height = Math.max(2, Math.round(d.viewport[1] * ratio / 2) * 2);
        }
        const mandatory = { chromeMediaSource: "tab", chromeMediaSourceId: d.token };
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { mandatory },
          video: d.visual ? {
            mandatory: {
              ...mandatory,
              maxWidth: width,
              maxHeight: height,
              maxFrameRate: fps
            }
          } : false
        });
        try {
          if (!channels.size) await init();
          const input = ctx.createMediaStreamSource(stream), line = new AudioWorkletNode(ctx, "line", { outputChannelCount: [2] }), gain = ctx.createGain(), pan = ctx.createStereoPanner();
          input.connect(line).connect(gain).connect(pan).connect(master);
          const { sampleRate, channelCount } = stream.getAudioTracks()[0].getSettings();
          const s = {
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
            voice: 1,
            bed: 1,
            startedAt: Date.now(),
            confirmedAt: 0,
            pan: 0,
            auto: true,
            base: 0,
            trim: 0,
            applied: 0,
            available: 0,
            history: [],
            crop: 10,
            gaps: 0
          };
          const c = {
            s,
            input,
            line,
            gain,
            pan,
            stream,
            continuity: new Continuity()
          };
          if (d.visual) {
            const v = c.video = document.createElement("video");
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
            if (channels.get(d.id) !== c) return;
            const { p, side, ...metrics } = data;
            if (s.t && s.t + 1 !== data.t) {
              s.gaps++;
              reset();
            }
            if (s.normalize && data.rms > 3e-3) {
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
              side.buffer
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
      var canvas = document.createElement("canvas");
      canvas.width = 16;
      canvas.height = 9;
      var g = canvas.getContext("2d", { willReadFrequently: true });
      setInterval(() => {
        if (!channels.size) return;
        const now = Date.now();
        if (tick && now - tick > 4e3) {
          log("Clock interruption");
          if (relay) endViewer("stalled");
          reset();
        }
        tick = now;
        if (ctx.state === "suspended") void ctx.resume().catch(() => {
        });
        if (busy && now - workerStarted > 12e3) {
          worker.terminate();
          runWorker();
          reset();
          log("Analysis restarted");
        }
        for (const { s } of channels.values()) {
          if (s.check?.pending && now - s.check.start > 12e3)
            s.check = { pending: false, at: now };
          if (s.stable && now - s.confirmedAt > 5500) s.stable = false;
        }
        notify();
        if (correction.running)
          void correction.poll().then((done) => {
            if (done) {
              log(correction.status.phase);
              reset(true);
            }
          });
        const visualTick = Math.round(ctx.currentTime * 10);
        for (const c of channels.values()) {
          const { video: v, s } = c;
          if (!v) continue;
          if (v.readyState < 2) {
            s.signal = "pending";
            s.motion = false;
            continue;
          }
          if (mode === "audio" && now - (s.signalAt ?? 0) < 400) continue;
          s.signalAt = now;
          s.resolution = [v.videoWidth, v.videoHeight];
          const k = s.crop / 100, w = v.videoWidth, h = v.videoHeight;
          g.drawImage(v, k * w, k * h, w * (1 - 2 * k), h * (1 - 2 * k), 0, 0, 16, 9);
          const pixels = g.getImageData(0, 0, 16, 9).data;
          const curr = Float32Array.from(
            { length: 144 },
            (_, i) => pixels[i * 4] * 0.2126 + pixels[i * 4 + 1] * 0.7152 + pixels[i * 4 + 2] * 0.0722
          );
          const dark = !pixels.some((n, i) => i % 4 !== 3 && n >= 14);
          if (!dark) s.visibleAt = ctx.currentTime;
          s.signal = dark && ctx.currentTime - (s.visibleAt ?? 0) > 2 ? "black" : dark ? "pending" : "visible";
          if (s.id === ref && relay && s.signal === "black") endViewer("black");
          if (mode !== "audio" && c.previous) {
            const delta = curr.map((x, i) => x - (c.older ?? c.previous)[i]), norm = Math.hypot(...delta);
            if (norm > 35) s.lastMotion = ctx.currentTime;
            s.motion = ctx.currentTime - (s.lastMotion ?? -5) < 2;
            worker.postMessage({
              id: s.id,
              t: visualTick,
              v: delta.map((x) => x / Math.max(60, norm))
            });
          }
          c.older = c.previous;
          c.previous = curr;
        }
        if (!busy && channels.size > 1 && performance.now() - last > Math.max(850, cost * 5)) {
          busy = true;
          workerStarted = now;
          last = performance.now();
          worker.postMessage({ ref, mode, generation, tick: visualTick });
        }
      }, 100);
      async function command(d) {
        const s = channels.get(d.id)?.s;
        if (d.cmd === "check" && channels.size > 1 && !correction.running) {
          for (const { s: s2 } of channels.values())
            if (s2.id !== ref) s2.check = { pending: true, start: Date.now() };
        }
        if (d.cmd === "metadata" && s) {
          if (d.title) s.title = d.title;
          if (d.site) s.site = d.site;
        }
        if (d.cmd === "add") await add(d);
        if (d.cmd === "sink" && channels.size && typeof d.value === "string")
          await ctx.setSinkId(d.value);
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
          if (d.cmd !== "probe" && (!s.stable || s.conflict || !Number.isFinite(lag) || lag <= 0 || lag > 18e4))
            throw Error("No confirmed lag");
          if (d.cmd === "viewer") {
            const c = channels.get(ref);
            if (!c.video || !c.s.hd || c.s.signal !== "visible" || typeof VideoEncoder === "undefined")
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
          s.interrupted = false;
          s.title = "Tab " + d.id;
          s.site = "";
          reset(true);
        }
        if (d.cmd === "reset" && channels.size) reset(true);
        if (d.cmd === "ref" && s) {
          releaseControls();
          ref = d.id;
          for (const c of channels.values()) {
            c.continuity = new Continuity();
            c.s.confirmedAt = c.s.signed = c.s.base = c.s.trim = 0;
          }
          reset();
        }
        if (d.cmd === "mode" && channels.size && ["audio", "video", "hybrid"].includes(d.value)) {
          mode = d.value;
          for (const c of channels.values()) {
            c.s.confirmedAt = 0;
            c.continuity = new Continuity();
          }
          reset();
        }
        if (d.cmd === "route" && ["mix", "monitor", "replace"].includes(d.value))
          route = d.value;
        if (d.cmd === "preset" && Array.isArray(d.values)) {
          if (["mix", "replace", "monitor"].includes(d.route)) route = d.route;
          if (Number.isFinite(d.masterVolume))
            masterVolume = Math.min(1, Math.max(0, d.masterVolume));
          if (["audio", "video", "hybrid"].includes(d.mode) && d.mode !== mode)
            await command({ cmd: "mode", value: d.mode });
          const used = /* @__PURE__ */ new Set();
          for (const c of channels.values()) {
            const p = d.values.find(
              (p2) => !used.has(p2) && p2.site && p2.site === c.s.site && (p2.ref == null || p2.ref === (c.s.id === ref))
            );
            used.add(p);
            if (!p) continue;
            for (const k of [
              "volume",
              "voice",
              "bed",
              "pan",
              "auto",
              "trim",
              "mono",
              "mute",
              "normalize",
              "crop"
            ])
              if (p[k] != null)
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
          const bounds = {
            volume: [0, 2],
            voice: [0, 2],
            bed: [0, 1],
            trim: [s.auto ? -18e4 : 0, 18e4],
            pan: [-1, 1],
            crop: [0, 40]
          };
          if (Object.hasOwn(bounds, d.key) && Number.isFinite(d.value)) {
            const [a, b] = bounds[d.key];
            if (d.key === "crop") reset();
            s[d.key] = Math.min(b, Math.max(a, d.value));
          }
          if (["solo", "mute", "auto", "mono", "normalize"].includes(d.key))
            s[d.key] = !!d.value;
        }
        if (!["get", "metadata", "check"].includes(d.cmd)) routeAll();
        notify();
        return {
          ...output(),
          masterVolume,
          correction: correction.status,
          policy: correction.suspended ? "manual" : policy,
          videoError,
          viewer: relay ? { ...relay.stats, playing: relay.playing, delay: relay.delay } : null,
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
          latency: ctx?.outputLatency
        };
      }
      var queue = Promise.resolve();
      chrome.runtime.onMessage.addListener((d, s, reply) => {
        if (d?.to !== "engine" || s.id !== chrome.runtime.id || s.url !== chrome.runtime.getURL("background.js"))
          return;
        queue = queue.then(() => command(d)).then(reply, (e) => reply({ error: String(e) }));
        return true;
      });
    }
  });
  require_engine();
})();
