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

  // src/identity.ts
  function matches(data, bits, offset, step, stride) {
    for (let i = 0; i < 64; i++) {
      const j = 4 * (offset + i % 16 * step + (i >> 4) * stride);
      const light = data[j] + data[j + 1] + data[j + 2];
      if (bits[i] ? light <= 510 : light >= 255) return false;
    }
    return true;
  }
  function locateTile(data, bits) {
    if (bits.length !== 64 || data.length !== 80 * 32 * 4) return false;
    for (let y = 0; y < 20; y += 2)
      for (let x = 0; x < 20; x += 2)
        if (matches(data, bits, y * 80 + x, 4, 320)) return true;
    return false;
  }
  var init_identity = __esm({
    "src/identity.ts"() {
      "use strict";
    }
  });

  // src/health.ts
  var labels;
  var init_health = __esm({
    "src/health.ts"() {
      "use strict";
      labels = {
        idle: ["neutral", "Idle|\u7A7A\u95F2|\u5F85\u6A5F"],
        pairing: ["analysis", "Pairing|\u7B49\u5F85\u914D\u5BF9|\u63A5\u7D9A\u5F85\u3061"],
        reference: ["reference", "Reference|\u53C2\u8003|\u57FA\u6E96"],
        acquiring: ["analysis", "Matching\u2026|\u5339\u914D\u4E2D\u2026|\u7167\u5408\u4E2D\u2026"],
        buffering: ["warning", "Buffering|\u7F13\u51B2\u4E2D|\u84C4\u7A4D\u4E2D"],
        locked: ["success", "Locked|\u5DF2\u9501\u5B9A|\u540C\u671F\u4E2D"],
        grace: [
          "neutral",
          "Recent lock \xB7 rechecking|\u4E0A\u6B21\u5DF2\u540C\u6B65 \xB7 \u590D\u6838\u4E2D|\u76F4\u524D\u306E\u540C\u671F\u3092\u518D\u78BA\u8A8D\u4E2D"
        ],
        holding: ["warning", "Holding delay|\u4FDD\u6301\u4E0A\u6B21\u5EF6\u8FDF|\u9045\u5EF6\u7DAD\u6301"],
        correcting: ["warning", "Correcting|\u6821\u6B63\u4E2D|\u8ABF\u6574\u4E2D"],
        verifying: ["analysis", "Verifying|\u590D\u6838\u4E2D|\u78BA\u8A8D\u4E2D"],
        manual: ["neutral", "Manual|\u624B\u52A8|\u624B\u52D5"],
        interrupted: ["error", "Interrupted|\u4FE1\u53F7\u4E2D\u65AD|\u4E2D\u65AD"],
        conflict: ["warning", "Conflict|\u8BC1\u636E\u51B2\u7A81|\u4E0D\u4E00\u81F4"],
        attention: ["warning", "Check sources|\u8BF7\u68C0\u67E5\u6765\u6E90|\u5165\u529B\u3092\u78BA\u8A8D"]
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
    const ceiling = videoBudget;
    return {
      bitrate,
      limit: Math.min(ceiling, Math.ceil(expected * 1.6 + 4194304)),
      frames: Math.ceil((delay + 2e3) * fps / 1e3) + 30,
      allowed: expected < ceiling * 0.9
    };
  }
  var maxSources, pcmBytes, mediaBudget, videoBudget;
  var init_video = __esm({
    "src/video.ts"() {
      "use strict";
      maxSources = 4;
      pcmBytes = 181 * 48e3 * 2 * 4;
      mediaBudget = 512 * 1024 * 1024;
      videoBudget = mediaBudget - maxSources * pcmBytes;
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
          this.selecting = !video;
          this.channel = new BroadcastChannel("castphase-" + (session || this.key));
          this.channel.onmessage = ({ data }) => {
            this.last = Date.now();
            if (data.type === "open" && !this.encoder && this.video)
              void this.start();
            if (!this.video && data.type === "config") {
              this.selecting = false;
              const { width, height, fps, bitrate, limit } = data;
              Object.assign(this.stats, { width, height, fps, bitrate, limit });
            }
            if (data.type === "close") this.end(data.reason || "");
            if (data.type === "progress") {
              if (data.delay !== this.delay) return;
              this.stats.queued = data.queued;
              this.stats.renderedAt = data.renderedAt;
              this.stats.measured = data.measured;
              this.stats.bytes = data.bytes;
              if (data.playing && data.renderedAt > 0 && (!this.playing || this.pending)) {
                if (!this.playing) this.displayedSince = Date.now();
                this.outputDelay = this.delay;
                this.pending = false;
                this.playing = true;
                ready();
              }
            }
          };
          this.timer = window.setInterval(() => {
            if (!this.video) this.channel.postMessage({ type: "heartbeat" });
            if (Date.now() - this.last > 8e3) this.end("timeout");
          }, 1e3);
        }
        video;
        delay;
        end;
        key = crypto.randomUUID();
        selecting = false;
        channel;
        encoder;
        timer = 0;
        last = Date.now();
        frames = 0;
        closed = false;
        playing = false;
        displayedSince = 0;
        // Keep the last acknowledged tap until the decoder actually presents
        // a frame for the new delay. Initial buffering has no previous tap.
        outputDelay = 0;
        get holdAudio() {
          return this.outputDelay > 0 && (!this.playing || Date.now() - this.stats.renderedAt > 1e3);
        }
        surplusSince = 0;
        lastObservation = 0;
        pending = false;
        shortfalls = 0;
        health = "";
        reportHealth(health) {
          if (!this.playing || this.health === health || this.closed) return;
          this.health = health;
          this.channel.postMessage({ type: "health", health });
        }
        follow(ms, now = Date.now()) {
          if (now - this.lastObservation > 5500)
            this.surplusSince = this.shortfalls = 0;
          this.lastObservation = now;
          if (!this.playing || this.pending || ms == null || !Number.isFinite(ms) || Math.abs(ms) > 18e4) {
            this.surplusSince = this.shortfalls = 0;
            return;
          }
          let delay;
          const growing = ms > this.delay + 80;
          if (growing) {
            this.surplusSince = 0;
            if (++this.shortfalls < 2) return;
            delay = Math.min(18e4, Math.ceil(ms + 120));
          } else {
            this.shortfalls = 0;
            const floor = Math.max(250, Math.ceil(ms + 160));
            if (this.delay - floor < 500) {
              this.surplusSince = 0;
              return;
            }
            this.surplusSince ||= now;
            if (now - this.surplusSince < 15e3) return;
            const elapsed = now - this.surplusSince - 15e3;
            const step = Math.min(160, 40 + 20 * Math.floor(elapsed / 1e3));
            delay = Math.max(floor, this.delay - step);
          }
          this.shortfalls = 0;
          const { width, height, fps } = this.stats;
          const plan = budget(width, height, fps, delay);
          if (!plan.allowed) return this.end("memory");
          this.health = "";
          this.delay = delay;
          this.stats.limit = plan.limit;
          this.pending = true;
          if (growing) this.playing = false;
          this.channel.postMessage({ type: "extend", delay, ...plan });
        }
        stats = {
          queued: 0,
          renderedAt: 0,
          measured: 0,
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
          const video = this.video;
          const width = this.stats.width = video.videoWidth & ~1, height = this.stats.height = video.videoHeight & ~1;
          const fps = this.stats.fps = Math.min(
            60,
            Math.max(
              1,
              Math.round(
                video.srcObject.getVideoTracks()[0].getSettings().frameRate || 30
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
                const count = video.getVideoPlaybackQuality().totalVideoFrames;
                if (count > 0 && count === previous) return;
                previous = count;
                if (encoder.encodeQueueSize > 3 || video.readyState < 2) {
                  this.stats.skipped++;
                  if (++overload > fps * 2) this.end("overload");
                  return;
                }
                try {
                  produced = Date.now();
                  overload = Math.max(0, overload - 1);
                  const frame = new VideoFrame(video, {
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

  // src/viewer.ts
  var require_viewer = __commonJS({
    "src/viewer.ts"() {
      init_identity();
      init_health();
      init_relay();
      var canvas = document.querySelector("canvas");
      var g = canvas.getContext("2d");
      var label = document.querySelector("output");
      var lang = localStorage.lang ?? (navigator.language.startsWith("zh") ? "1" : navigator.language.startsWith("ja") ? "2" : "0");
      var t = (s) => s.split("|")[lang];
      var [key, requested] = location.hash.slice(1).split(":");
      var channel = new BroadcastChannel("castphase-" + key);
      var local;
      var stream;
      var pick = document.createElement("button");
      var probe = document.createElement("canvas");
      probe.width = 16;
      probe.height = 9;
      var pixels = probe.getContext("2d", { willReadFrequently: true });
      var lastVisible = 0;
      var lastProbe = 0;
      var health = "verifying";
      var selecting = !!requested;
      function release() {
        stream?.getTracks().forEach((track) => track.stop());
        local?.close("");
        pick.remove();
      }
      var renderedAt = 0;
      var measured = 0;
      var displayed = 0;
      var fps = 0;
      var mark = performance.now();
      var decoder;
      var limit = 0;
      var maxFrames = 0;
      var delay = 0;
      var bytes = 0;
      var heartbeat = Date.now();
      var last = Date.now();
      var playing = false;
      var ended = false;
      var frames = [];
      var full = document.getElementById("full");
      var closeButton = document.getElementById("close");
      full.textContent = t("Full screen|\u5168\u5C4F|\u5168\u753B\u9762");
      closeButton.textContent = t("Close|\u5173\u95ED|\u9589\u3058\u308B");
      full.onclick = () => void canvas.requestFullscreen();
      closeButton.onclick = () => window.close();
      function stop(reason) {
        if (ended) return;
        ended = true;
        release();
        clearInterval(tick);
        clearInterval(report);
        if (decoder?.state === "configured") decoder.close();
        frames.length = 0;
        g.clearRect(0, 0, canvas.width, canvas.height);
        channel.postMessage({ type: "close", reason });
        channel.close();
        label.textContent = reason === "source" ? t(
          "Cannot verify the picture. Share the original picture tab.|\u65E0\u6CD5\u6838\u9A8C\uFF0C\u8BF7\u5171\u4EAB\u539F\u753B\u9762\u6807\u7B7E\u9875\u3002|\u5143\u306E\u6620\u50CF\u30BF\u30D6\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3002"
        ) : reason === "cancelled" ? t(
          "Sharing cancelled or denied|\u5DF2\u53D6\u6D88\u6216\u672A\u6388\u6743\u5171\u4EAB|\u5171\u6709\u3092\u30AD\u30E3\u30F3\u30BB\u30EB\u3057\u307E\u3057\u305F"
        ) : reason === "tab-only" ? t(
          "Only browser tabs are supported|\u53EA\u80FD\u5171\u4EAB\u6D4F\u89C8\u5668\u6807\u7B7E\u9875|\u30D6\u30E9\u30A6\u30B6\u30BF\u30D6\u306E\u307F\u5BFE\u5FDC"
        ) : reason ? t("Video unavailable|\u753B\u9762\u4E0D\u53EF\u7528|\u6620\u50CF\u3092\u5229\u7528\u3067\u304D\u307E\u305B\u3093") + " \xB7 " + reason : t("Stopped|\u5DF2\u505C\u6B62|\u505C\u6B62");
      }
      channel.onmessage = ({ data }) => {
        if (ended) return;
        if (data.type === "health") {
          if (Object.hasOwn(labels, data.health)) health = data.health;
          return;
        }
        if (data.type === "heartbeat") {
          heartbeat = Date.now();
          return;
        }
        last = Date.now();
        if (data.type === "ended") {
          stop(data.reason);
          return;
        }
        try {
          if (data.type === "extend") {
            const growing = data.delay > delay;
            delay = data.delay;
            if (growing) lastVisible = Date.now() + delay;
            limit = data.limit;
            maxFrames = data.frames;
            playing = false;
            health = "verifying";
          }
          if (data.type === "config") {
            lastVisible = Date.now() + data.delay;
            canvas.width = data.width;
            canvas.height = data.height;
            delay = data.delay;
            limit = data.limit;
            maxFrames = data.frames;
            decoder = new VideoDecoder({
              output(frame) {
                try {
                  if (!ended && Date.now() - frame.timestamp / 1e3 >= delay) {
                    if (requested && Date.now() - lastProbe >= 400) {
                      lastProbe = Date.now();
                      pixels.drawImage(frame, 0, 0, 16, 9);
                      if (pixels.getImageData(0, 0, 16, 9).data.some((v, i) => i % 4 !== 3 && v >= 14))
                        lastVisible = lastProbe;
                      else if (lastProbe - lastVisible > 2e3) return stop("black");
                      else if (!playing) return;
                    }
                    g.drawImage(frame, 0, 0);
                    renderedAt = Date.now();
                    measured = renderedAt - frame.timestamp / 1e3;
                    playing = true;
                    displayed++;
                  }
                } finally {
                  frame.close();
                }
              },
              error: () => stop("decoder")
            });
            decoder.configure({ codec: "vp8" });
          }
          if (data.type === "frame") {
            const chunk = new EncodedVideoChunk({
              type: data.key ? "key" : "delta",
              timestamp: data.timestamp,
              data: data.bytes
            });
            frames.push(chunk);
            bytes += chunk.byteLength;
            if (bytes > limit || frames.length > maxFrames) stop("memory");
          }
        } catch {
          stop("codec");
        }
      };
      var tick = setInterval(() => {
        if (requested && Date.now() - heartbeat > 8e3 || !selecting && Date.now() - last > 6e3) {
          stop("timeout");
          return;
        }
        while (decoder && frames.length && frames[0].timestamp / 1e3 + delay <= Date.now() && decoder.decodeQueueSize < 5) {
          const frame = frames.shift();
          if (Date.now() - frame.timestamp / 1e3 - delay > 1500) {
            stop("overload");
            return;
          }
          bytes -= frame.byteLength;
          try {
            decoder.decode(frame);
          } catch {
            stop("decoder");
            return;
          }
        }
      }, 10);
      var report = setInterval(() => {
        if (performance.now() - mark >= 1e3) {
          fps = Math.round(displayed * 1e3 / (performance.now() - mark));
          displayed = 0;
          mark = performance.now();
        }
        const queued = frames.length ? Math.min(delay, Date.now() - frames[0].timestamp / 1e3) : 0;
        if (!selecting)
          label.textContent = (playing ? t(health === "locked" ? "In sync|\u5DF2\u540C\u6B65|\u540C\u671F\u6E08\u307F" : labels[health][1]) : t("Video ready in|\u753B\u9762\u7F13\u5B58\u5269\u4F59|\u6620\u50CF\u6E96\u5099\u307E\u3067")) + " \xB7 " + ((playing ? measured : delay - queued) / 1e3).toFixed(2) + " s \xB7 " + canvas.width + "\xD7" + canvas.height + " \xB7 " + (bytes / 1048576).toFixed(1) + " MiB \xB7 " + fps + " fps";
        channel.postMessage({
          type: "progress",
          delay,
          queued,
          bytes,
          playing,
          renderedAt,
          measured
        });
      }, 200);
      window.addEventListener("pagehide", () => stop(""));
      async function checkTab(video, alternate = false) {
        const proof = await chrome.runtime.sendMessage({ to: "identify", alternate });
        if (!proof?.size) return false;
        const [w, h, x, y, width, height] = proof.size;
        const canvas2 = document.createElement("canvas");
        canvas2.width = 80;
        canvas2.height = 32;
        const read = canvas2.getContext("2d", { willReadFrequently: true });
        read.imageSmoothingEnabled = false;
        const sample = (fit = false) => {
          const vw = video.videoWidth, vh = video.videoHeight;
          const scale = Math.min(vw / w, vh / h);
          const sx = fit ? scale : vw / w, sy = fit ? scale : vh / h;
          read.drawImage(
            video,
            (x - width / 8) * sx + (vw - w * sx) / 2,
            (y - height / 2) * sy + (vh - h * sy) / 2,
            width * sx * 1.25,
            height * sy * 2,
            0,
            0,
            80,
            32
          );
          return locateTile(read.getImageData(0, 0, 80, 32).data, proof.bits);
        };
        const visible = () => sample() || video.videoWidth * h !== video.videoHeight * w && sample(true);
        let found = false;
        try {
          for (let i = 0; i < 30 && !ended; i++) {
            if (visible()) {
              found = true;
              break;
            }
            await new Promise((resolve) => setTimeout(resolve, 60));
          }
        } finally {
          await chrome.runtime.sendMessage({ to: "identify", clear: true });
        }
        if (ended) return false;
        if (!found) return alternate ? false : checkTab(video, true);
        for (let i = 0; i < 20 && !ended; i++) {
          await new Promise((resolve) => setTimeout(resolve, 60));
          if (!visible()) return true;
        }
        return false;
      }
      if (selecting) {
        label.textContent = t(
          "Share the original picture tab only|\u8BF7\u9009\u62E9\u539F\u753B\u9762\u6240\u5728\u7684\u6807\u7B7E\u9875|\u5143\u6620\u50CF\u306E\u30BF\u30D6\u3092\u9078\u629E\u3057\u3066\u304F\u3060\u3055\u3044"
        );
        pick.textContent = t("Select picture tab|\u9009\u62E9\u753B\u9762\u6807\u7B7E\u9875|\u6620\u50CF\u30BF\u30D6\u3092\u9078\u629E");
        full.before(pick);
        pick.onclick = async () => {
          pick.disabled = true;
          try {
            stream = await navigator.mediaDevices.getDisplayMedia({
              video: {
                displaySurface: "browser",
                width: { max: 3840 },
                height: { max: 2160 },
                frameRate: { max: 60 }
              },
              audio: false,
              selfBrowserSurface: "exclude",
              monitorTypeSurfaces: "exclude",
              surfaceSwitching: "exclude"
            });
            if (ended) return release();
            const track = stream.getVideoTracks()[0];
            if (track.getSettings().displaySurface !== "browser")
              return stop("tab-only");
            track.onended = () => stop("");
            const video = document.createElement("video");
            video.muted = true;
            video.srcObject = stream;
            await video.play();
            if (ended) return;
            label.textContent = t(
              "Verifying picture tab|\u6B63\u5728\u6838\u9A8C\u753B\u9762\u6807\u7B7E\u9875|\u6620\u50CF\u30BF\u30D6\u3092\u78BA\u8A8D\u4E2D"
            );
            if (!await checkTab(video)) return stop("source");
            if (ended) return;
            local = new Relay(key, video, Number(requested), stop, () => {
            });
            selecting = false;
            pick.remove();
            channel.postMessage({ type: "open" });
          } catch {
            stop("cancelled");
          }
        };
      } else channel.postMessage({ type: "open" });
    }
  });
  require_viewer();
})();
