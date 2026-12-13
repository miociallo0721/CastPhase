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

  // src/timing.ts
  function edit(data, op) {
    const limit = (x) => Math.max(0, Math.min(18e4, x));
    if (op.kind === "toggle") {
      if (data.auto) data.autoTrim = data.trim;
      else data.manualDelay = data.trim;
      data.auto = !data.auto;
      data.trim = data.auto ? data.autoTrim ?? 0 : data.manualDelay ?? data.target;
    }
    const base = data.auto ? data.base : 0;
    if (op.kind === "reset") data.trim = 0;
    if (op.kind === "absolute" || op.kind === "delta")
      data.trim = Math.round(
        limit(op.value + (op.kind === "delta" ? data.target : 0)) - base
      );
    data.trim = Math.max(data.auto ? -18e4 : 0, Math.min(18e4, data.trim));
    data.target = limit(base + data.trim);
    return data;
  }
  function forgetBaseline(s) {
    Object.assign(s, {
      base: 0,
      signed: 0,
      history: [],
      autoTrim: void 0,
      manualDelay: void 0,
      trim: s.auto ? 0 : s.trim
    });
  }
  var init_timing = __esm({
    "src/timing.ts"() {
      "use strict";
    }
  });

  // src/continuity.ts
  var Continuity;
  var init_continuity = __esm({
    "src/continuity.ts"() {
      "use strict";
      Continuity = class {
        value;
        last = 0;
        pending;
        repeats = 0;
        previousVote = 0;
        history = [];
        drift = null;
        clearEvidence() {
          this.pending = void 0;
          this.repeats = 0;
          this.history = [];
          this.drift = null;
        }
        accept(t, v, visual, maxGap = 5e3) {
          const tolerance = visual ? 110 : 22;
          if (v == null || !Number.isFinite(v) || Math.abs(v) > 18e4) {
            this.pending = void 0;
            this.repeats = 0;
            return false;
          }
          if (t - this.previousVote > maxGap) this.clearEvidence();
          this.previousVote = t;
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
    const ceiling = videoBudget;
    return {
      bitrate,
      limit: Math.min(ceiling, Math.ceil(expected * 1.6 + 4194304)),
      frames: Math.ceil((delay + 2e3) * fps / 1e3) + 30,
      allowed: expected < ceiling * 0.9
    };
  }
  var maxSources, pcmBytes, mediaBudget, videoBudget, profiles;
  var init_video = __esm({
    "src/video.ts"() {
      "use strict";
      maxSources = 4;
      pcmBytes = 181 * 48e3 * 2 * 4;
      mediaBudget = 512 * 1024 * 1024;
      videoBudget = mediaBudget - maxSources * pcmBytes;
      profiles = {
        source: [3840, 2160, 60],
        hd: [1920, 1080, 60],
        economy: [1280, 720, 30]
      };
    }
  });

  // src/health.ts
  function evidenceLimit(s, ref, now) {
    return ref && now - (ref.activityAt ?? 0) < 1e3 && now - (s.activityAt ?? 0) < 1e3 ? Math.max(5500, Math.min(12e3, s.evidenceLimit ?? 5500)) : 5500;
  }
  function sessionHealth(rows, c) {
    const missing = (s) => !c.running || s.interrupted || c.clock - (s.t ?? -1) > 50;
    const ref = rows.find((s) => s.id === c.ref);
    const offline = !ref || missing(ref);
    const checking = rows.some((s) => s.check?.pending);
    const states = rows.map((s) => {
      const reference = s === ref;
      const evidenceAge = s.confirmedAt ? Math.max(0, c.now - s.confirmedAt) : null;
      const confirmed = !!s.stable && Number.isFinite(s.ms) && evidenceAge !== null && evidenceAge <= evidenceLimit(s, ref, c.now) && !s.conflict && !offline && !missing(s);
      const executed = !s.fading && Math.abs(s.target - s.applied) <= 1;
      const residual = confirmed ? s.ms + c.picture - s.applied + (s.auto ? s.trim : 0) : null;
      const limit = s.audio?.valid ? 80 : 150;
      function state() {
        if (offline || missing(s)) return "interrupted";
        if (s.conflict) return "conflict";
        if (c.correcting) return "correcting";
        if (checking || c.verifying) return "verifying";
        if (c.attention) return "attention";
        if (c.loading || s.target > s.available * 1e3) return "buffering";
        if (reference) return executed ? "reference" : "correcting";
        if (!s.auto) return "manual";
        if (c.videoOnly && [s.signal, ref?.signal].includes("black"))
          return "attention";
        if (!confirmed && s.recentLock && executed && evidenceAge !== null && evidenceAge <= 2800 && (s.ms == null || Math.abs(s.ms - s.signed) <= 20) && Math.abs(s.signed + c.picture - s.applied + s.trim) <= 80)
          return "grace";
        if (!confirmed)
          return c.now - (s.confirmedAt || s.startedAt) > 6e4 ? "attention" : s.confirmedAt ? "holding" : "acquiring";
        if (!executed) return "correcting";
        if (s.ms + c.picture < -80 || s.ms + c.picture > 18e4 || residual === null || Math.abs(residual) > limit)
          return "attention";
        return "locked";
      }
      return {
        condition: state(),
        confirmed,
        executed,
        residual,
        evidenceAge,
        committed: s.confirmedAt ? s.signed : null,
        confidence: confirmed ? (s.audio?.valid ? s.audio.score : s.video?.score) ?? null : null
      };
    });
    const health = priority.find((p) => states.some((s) => s.condition === p)) ?? (rows.length ? "pairing" : "idle");
    return { health, states };
  }
  var priority;
  var init_health = __esm({
    "src/health.ts"() {
      "use strict";
      priority = [
        "interrupted",
        "conflict",
        "attention",
        "correcting",
        "verifying",
        "buffering",
        "holding",
        "acquiring",
        "manual",
        "grace",
        "locked",
        "pairing",
        "idle"
      ];
    }
  });

  // src/evidence.ts
  function current(d, active, age) {
    return d.generation === active.generation && d.request === active.request && d.epoch === active.epoch && age >= 0 && age <= 3e3;
  }
  function verify(d, check, now, clock) {
    const span = d.audio?.valid ? 3e3 : 5e3;
    return d.epoch === check.epoch && d.generation === check.generation && d.request > check.request && now - check.start >= span && now - check.start <= 12e3 && d.stable && !d.conflict && Number.isFinite(d.ms) && d.watermarks.length === 2 && d.watermarks.every(
      (t, i) => t >= check.floor + span / 20 && clock - t <= 150 && d.activity[i] > check.floor
    );
  }
  function cadence(cost, count, split) {
    if (!split || count < 2) return { period: interval(cost), gap: 5e3 };
    const period = Math.min(interval(cost), 2600 / count);
    const gap = Math.min(
      10500,
      Math.max(5e3, Math.ceil((Math.max(cost, period) + 250) * count))
    );
    return { period, gap };
  }
  var interval;
  var init_evidence = __esm({
    "src/evidence.ts"() {
      "use strict";
      interval = (cost) => Math.min(2600, Math.max(850, cost * 2));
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
        deadline = 0;
        verifyUntil = 0;
        get verifying() {
          return this.status.result === "verifying";
        }
        expire(now) {
          if (this.verifying && now > this.verifyUntil) {
            this.status.result = "inconclusive";
            this.blocked = true;
          }
        }
        observe(id, ms, applied, settled, limit) {
          if (!this.verifying || id !== this.id || !Number.isFinite(ms)) return;
          if (ms < -80) {
            this.status.result = "insufficient";
            this.status.residual = ms - applied;
            this.blocked = !this.allowed || this.attempts >= 2 || this.status.measurement === "caught" || this.status.measurement === "external";
          } else if (settled) {
            this.status.residual = ms - applied;
            if (Math.abs(ms - applied) > limit) {
              this.status.result = "inconclusive";
              this.blocked = true;
            } else
              this.status.result = this.status.measurement === "over" || ms > 80 ? "partial" : "aligned";
          }
        }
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
          if (action === "cancel")
            return chrome.runtime.sendMessage({
              to: "player",
              action,
              key: this.key,
              tab: this.tab,
              seconds
            });
          let timer;
          const expired = new Promise((_, reject) => {
            timer = setTimeout(() => reject(Error("timeout")), 4e3);
          });
          return Promise.race([
            expired,
            chrome.runtime.sendMessage({
              to: "player",
              action,
              key: this.key,
              tab: this.tab,
              seconds
            })
          ]).finally(() => clearTimeout(timer));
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
          if (this.active || this.verifying || !Number.isFinite(ms) || ms <= 0 || ms > 18e4)
            return;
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
            this.status = { ...response, requestedMs: ms };
            this.deadline = Math.max(Date.now(), response.until ?? 0) + 2e4;
            this.active = ["pause", "seek", "slow"].includes(response.phase);
            if (this.active) {
              this.attempts++;
              this.blocked = false;
            } else if (action !== "probe" || response.phase !== "ready") {
              this.status.result = "unavailable";
              this.blocked = true;
            }
          } catch (e) {
            if (this.key === key)
              this.fail(
                e instanceof Error && e.message === "timeout" ? "timeout" : "permission"
              );
          }
        }
        fail(phase) {
          if (this.key) void this.send("cancel").catch(() => {
          });
          this.status = {
            ...this.status,
            phase,
            result: phase === "caught" ? "caught" : "unavailable"
          };
          this.blocked = true;
          this.active = false;
        }
        async poll() {
          if (!this.active || this.checking || this.status.phase === "checking")
            return false;
          const key = this.key;
          this.checking = true;
          try {
            if (Date.now() > this.deadline) {
              this.fail("timeout");
              return true;
            }
            const result = await this.send("poll");
            if (this.key !== key) return false;
            this.status = { ...this.status, ...result };
            if (["pause", "seek", "slow", "verify"].includes(result.phase))
              return false;
            this.active = false;
            this.next = Date.now() + 6500;
            if (result.phase === "done") {
              this.status.result = "verifying";
              this.verifyUntil = Date.now() + 2e4;
            } else {
              this.blocked = true;
              this.status.result = result.phase === "caught" ? "caught" : result.phase === "interrupted" ? "interrupted" : "unavailable";
              void this.send("cancel").catch(() => {
              });
            }
            return true;
          } catch (e) {
            if (key === this.key) {
              this.fail(
                e instanceof Error && e.message === "timeout" ? "timeout" : "permission"
              );
              return true;
            }
            return false;
          } finally {
            if (key === this.key) this.checking = false;
          }
        }
        consider(tab, id, ms) {
          if (this.active || this.verifying || !this.allowed || this.blocked || !Number.isFinite(ms))
            return;
          if (ms >= -80) {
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
  function requiredDelay(rows, request) {
    let lag = -Infinity, fresh = false;
    for (const row of rows) {
      if (!row.auto) continue;
      if (!row.confirmed) return;
      fresh ||= row.request === request;
      lag = Math.max(lag, -row.signed);
    }
    return fresh ? lag : void 0;
  }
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

  // src/engine.ts
  var require_engine = __commonJS({
    "src/engine.ts"() {
      init_timing();
      init_continuity();
      init_video();
      init_health();
      init_evidence();
      init_correction();
      init_relay();
      var badge = "";
      var tick = 0;
      var workerStarted = 0;
      var health = "idle";
      var request = 0;
      var epoch = 0;
      var revision = 0;
      var rotation = 0;
      var splitUntil = 0;
      var cycleCost = 0;
      var voteGap = 5e3;
      var active = { generation: 0, request: 0, epoch: 0 };
      var clock = () => Math.floor((ctx?.currentTime ?? 0) * 50);
      function pictureDelay() {
        return relay?.playing ? relay.stats.measured : 0;
      }
      function stalledPicture() {
        return !!relay?.playing && relay.holdAudio;
      }
      var pictureHeld = false;
      function notify() {
        const hold = !!relay?.holdAudio;
        if (hold !== pictureHeld) {
          pictureHeld = hold;
          routeAll();
        }
        const now = Date.now();
        correction.expire(now);
        const sources = Array.from(channels.values(), (c) => c.s);
        if (correction.verifying && ctx.state === "running" && !channels.get(ref)?.s.interrupted) {
          for (const s of sources)
            if (s.id !== ref && s.stable && !s.interrupted && !s.conflict && s.ms != null && now - s.confirmedAt <= 3e3) {
              correction.observe(
                s.id,
                s.ms,
                s.applied - (s.auto ? s.trim : 0),
                !s.fading && Math.abs(s.target - s.applied) <= 1,
                s.audio?.valid ? 80 : 150
              );
            }
        }
        const snapshot = sessionHealth(sources, {
          now,
          ref,
          picture: pictureDelay(),
          running: !stalledPicture() && ctx?.state === "running" && (!busy || now - workerStarted <= 3e3),
          correcting: correction.running,
          verifying: correction.verifying || !!relay?.playing && now - relay.displayedSince < 5500 && sources.some(
            (s) => s.id !== ref && s.auto && s.confirmedAt < relay.displayedSince
          ),
          attention: !!videoError || correction.suspended,
          loading: !!relay && !relay.playing,
          videoOnly: mode === "video",
          clock: clock()
        });
        sources.forEach((s, i) => {
          Object.assign(s, snapshot.states[i]);
          if (s.condition !== "locked" && s.condition !== "grace")
            s.recentLock = false;
        });
        const next = health = snapshot.health;
        relay?.reportHealth(next);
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
          const audible = !pictureHeld && !s.mute && (solo ? s.solo : route === "mix" || route === "monitor" === (s.id === ref));
          gain.gain.setTargetAtTime(
            audible ? masterVolume * s.volume * (s.normalize ? s.factor ?? 1 : 1) : 0,
            ctx.currentTime,
            0.015
          );
          pan.pan.setTargetAtTime(s.pan, ctx.currentTime, 0.015);
          const picture = relay?.outputDelay ?? 0;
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
      function reset(moved = false, changedSource = false) {
        generation++;
        epoch++;
        worker?.postMessage({ reset: true });
        for (const c of channels.values()) {
          if (changedSource) {
            forgetBaseline(c.s);
            c.settledSince = void 0;
          }
          c.older = c.previous = void 0;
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
              if (cost > 1800 || Date.now() < splitUntil && cost * (channels.size - 1) > 1800)
                splitUntil = Date.now() + 3e4;
              cycleCost = Math.max(cost, cycleCost * 0.92);
            }
            busy = false;
            if (relay && current(
              active,
              { generation, epoch, request },
              Date.now() - workerStarted
            )) {
              const rows = Array.from(channels.values(), (c2) => c2.s).filter(
                (s2) => s2.id !== ref
              );
              if (!rows.some((s2) => s2.check?.pending)) {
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
          if (d.watermarks?.some((t) => clock() - t > 150)) {
            s.stable = false;
            s.recentLock = false;
            s.ms = null;
            s.audio = s.video = null;
            continuity.clearEvidence();
            return;
          }
          if (s.check?.pending) {
            if (!d.stable || d.conflict) s.stable = false;
            if (!stalledPicture() && verify(d, s.check, now, clock()) && !s.fading && Math.abs(s.target - s.applied) <= 1) {
              const residual = d.ms + pictureDelay() - s.applied + (s.auto ? s.trim : 0);
              if (Math.abs(residual) > (d.audio?.valid ? 80 : 150)) s.stable = false;
              s.check = {
                pending: false,
                residual,
                at: now,
                epoch,
                request,
                watermarks: d.watermarks
              };
            }
            return;
          }
          if ([...channels.values()].some((c2) => c2.s.check?.pending)) return;
          s.recentLock = ["locked", "grace"].includes(s.condition) && !d.conflict;
          const valid = continuity.accept(
            now,
            d.stable && !d.conflict ? d.ms : void 0,
            !d.audio?.valid,
            voteGap
          );
          d.stable = valid;
          d.drift = continuity.drift;
          if (!!s.stable !== !!d.stable)
            log(d.stable ? "Match confirmed" : "Match lost");
          Object.assign(s, { stable: false, drift: null }, d);
          if (d.stable) {
            s.evidenceLimit = channels.size > 2 && now < splitUntil ? Math.min(12e3, voteGap + Math.max(500, now - workerStarted)) : 5500;
            s.confirmedAt = now - Math.max(0, clock() - Math.min(...d.watermarks)) * 20;
            s.signed = continuity.value;
            s.base = Math.max(0, s.signed);
            routeAll();
            if (!relay && channels.size === 2 && s.auto && !d.conflict && Math.abs(d.ms - s.signed) <= 80)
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
      async function add(d) {
        if (channels.has(d.id)) throw Error("Already connected");
        if (channels.size >= maxSources) throw Error("Source limit");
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
          if (channels.size > 2 && (correction.allowed || correction.running || correction.verifying || correction.suspended)) {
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
            if (mode !== "video" && data.rms > 1e-4) s.activityAt = Date.now();
            Object.assign(s, metrics);
            if (mode === "video") {
              c.wave = p;
              return;
            }
            c.wave ??= new Float32Array(p.length);
            c.wave.set(p);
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
      var canvas = document.createElement("canvas");
      canvas.width = 16;
      canvas.height = 9;
      var g = canvas.getContext("2d", { willReadFrequently: true });
      setInterval(() => {
        if (!channels.size) return;
        const now = Date.now();
        if (tick && now - tick > 4e3) {
          log("Clock interruption");
          correction.cancel();
          policy = "manual";
          if (relay) endViewer("stalled");
          reset(true);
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
          if (s.check && s.check.pending === false && now - s.check.at > 3e4)
            s.check = null;
          if (s.check?.pending && now - s.check.start > 12e3) {
            s.stable = false;
            s.check = { pending: false, at: now };
          }
          if (s.stable && (now - s.confirmedAt > evidenceLimit(s, channels.get(ref)?.s, now) || busy && now - workerStarted > 3e3 || ctx.state !== "running"))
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
        for (const c of channels.values()) {
          const { s, line } = c;
          const settled = health === "locked" || health === "grace" || health === "manual" && (s.id === ref || s.condition === "manual" || s.condition === "locked");
          if (!settled) c.settledSince = void 0;
          else c.settledSince ??= now;
          if (now - (c.lastResize ?? 0) < 200) continue;
          const demand = Math.ceil(Math.max(s.applied, s.target) / 1e3);
          const stable = c.settledSince != null && now - c.settledSince >= 3e4;
          const keep = Math.min(
            181,
            stable ? s.id === ref ? demand + 6 : Math.ceil((demand + 7) / 5) * 5 + 1 : channels.size === 1 ? 31 : Math.max(31, Math.ceil(s.available) + 5)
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
          if (s.id === ref && relay && s.hd && s.signal === "black")
            endViewer("black");
          if (mode !== "audio" && c.previous) {
            const delta = curr.map((x, i) => x - (c.older ?? c.previous)[i]), norm = Math.hypot(...delta);
            if (norm > 35) {
              s.lastMotion = ctx.currentTime;
              s.activityAt = now;
            }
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
        const schedule = cadence(
          Math.max(cost, cycleCost),
          channels.size - 1,
          now < splitUntil
        );
        if (!busy && channels.size > 1 && !correction.running && performance.now() - last > schedule.period) {
          voteGap = schedule.gap;
          busy = true;
          workerStarted = now;
          last = performance.now();
          const aux = [...channels.values()].filter((c) => c.s.id !== ref);
          const hints = Object.fromEntries(
            aux.filter((c) => c.s.confirmedAt).map((c) => [c.s.id, c.s.signed])
          );
          active = { generation, epoch, request: ++request };
          const only = now < splitUntil && aux.length > 1 ? aux[rotation++ % aux.length].s.id : void 0;
          worker.postMessage({
            ref,
            mode,
            ...active,
            tick: visualTick,
            hints,
            only,
            voteGap
          });
        }
      }, 100);
      var acknowledgements = /* @__PURE__ */ new Map();
      async function command(d) {
        const s = channels.get(d.id)?.s;
        if (d.cmd === "set" && d.instance && s?.instance !== d.instance)
          throw Error("Stale source");
        if (d.cmd === "check" && (relay && !relay.playing || stalledPicture() || [...channels.values()].some((c) => c.s.interrupted))) {
          for (const { s: s2 } of channels.values())
            if (s2.id !== ref) s2.check = { pending: false, at: Date.now() };
          d = { cmd: "get" };
        }
        if (d.cmd === "check" && channels.size > 1 && !correction.running && !correction.verifying) {
          epoch++;
          worker.postMessage({ check: true });
          for (const { s: s2 } of channels.values())
            if (s2.id !== ref)
              s2.check = {
                pending: true,
                start: Date.now(),
                floor: clock(),
                request,
                generation,
                epoch
              };
        }
        if ([
          "align",
          "preset",
          "viewer",
          "endViewer",
          "auto",
          "pause",
          "slow",
          "seek",
          "ref",
          "mode"
        ].includes(d.cmd) || d.cmd === "set" && ["auto", "trim"].includes(d.key)) {
          for (const { s: s2 } of channels.values()) if (s2.check) s2.check = null;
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
            if (pending) reset(true);
          } else if (!relay && !correction.running && channels.size === 2) {
            correction.cancel();
            policy = "auto";
            correction.allowed = true;
          }
        }
        if (d.cmd === "endViewer") endViewer();
        if (["probe", "seek", "pause", "slow", "auto", "viewer"].includes(d.cmd)) {
          if (!s || s.id === ref || correction.running || correction.verifying || relay)
            throw Error("Unavailable");
          const lag = -(s.ms ?? NaN);
          if (d.cmd !== "probe" && (!s.confirmed || s.conflict || !Number.isFinite(lag) || lag <= 0 || lag > 18e4))
            throw Error("No confirmed lag");
          if (d.cmd === "viewer") {
            const c = channels.get(ref);
            if (typeof VideoEncoder === "undefined" || c.s.hd && c.s.signal === "black")
              throw Error("Video unavailable");
            correction.cancel();
            policy = "manual";
            videoError = "";
            relay = new Relay(
              "",
              c.s.hd ? c.video : void 0,
              lag,
              endViewer,
              routeAll
            );
          } else await correction.start(ref, d.id, Math.max(1, lag || 1), d.cmd);
        }
        if (d.cmd === "stop") for (const id of channels.keys()) remove(id);
        if (d.cmd === "remove") remove(d.id);
        if (d.cmd === "navigation" && s) {
          releaseControls();
          s.interrupted = channels.get(s.id).stream.getAudioTracks().some((t) => t.muted);
          s.title = "Tab " + d.id;
          s.site = "";
          s.instance = crypto.randomUUID();
          channels.get(s.id).line.port.postMessage({ flush: true });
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
        if (d.cmd === "mode" && channels.size && ["audio", "video", "hybrid"].includes(d.value) && mode !== d.value) {
          mode = d.value;
          reset(true);
        }
        if (d.cmd === "route" && ["mix", "monitor", "replace"].includes(d.value))
          route = d.value;
        if (d.cmd === "preset" && Array.isArray(d.values)) {
          if (d.version !== 2 || ref !== d.ref || d.instances?.length !== channels.size || [...channels.values()].some((c) => !d.instances.includes(c.s.instance)) || d.values.length > channels.size || new Set(d.values.map((v) => v.instance)).size !== d.values.length || d.values.some(
            (p) => ![...channels.values()].some(
              (c) => c.s.instance === p.instance && p.site && p.site === c.s.site
            )
          ))
            throw Error("Preset mapping changed");
          if (["mix", "replace", "monitor"].includes(d.route)) route = d.route;
          if (Number.isFinite(d.masterVolume))
            masterVolume = Math.min(1, Math.max(0, d.masterVolume));
          if (["audio", "video", "hybrid"].includes(d.mode) && d.mode !== mode)
            await command({ cmd: "mode", value: d.mode });
          for (const c of channels.values()) {
            const p = d.values.find((p2) => p2.instance === c.s.instance);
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
              "crop"
            ])
              if (p[k] != null)
                await command({ cmd: "set", key: k, id: c.s.id, value: p[k] });
          }
        }
        if (d.cmd === "align" && s) {
          if (s.id === ref || s.instance !== d.instance || typeof d.client !== "string" || !Number.isSafeInteger(d.seq) || !Number.isFinite(d.op?.value) || !["absolute", "toggle", "delta", "reset"].includes(d.op.kind))
            throw Error("Stale adjustment");
          if (d.seq > (acknowledgements.get(d.client) ?? 0)) {
            if (acknowledgements.size >= 128)
              acknowledgements.delete(acknowledgements.keys().next().value);
            acknowledgements.set(d.client, d.seq);
            const data = {
              ...s,
              base: relay?.outputDelay ? s.signed + relay.outputDelay : s.base
            };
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
            if (d.key === "crop" && s.crop !== d.value) reset();
            s[d.key] = Math.min(b, Math.max(a, d.value));
          }
          if (["solo", "mute", "auto", "mono", "normalize"].includes(d.key))
            s[d.key] = !!d.value;
        }
        if (!["get", "metadata", "check"].includes(d.cmd)) routeAll();
        notify();
        return {
          ...d.compact ? {} : output(),
          ack: acknowledgements.get(d.client),
          revision: ++revision,
          sessionHealth: health,
          generation,
          epoch,
          request,
          voteGap,
          maxSources,
          mediaBudgetMiB: mediaBudget / 1048576,
          ringMiB: Array.from(channels.values()).reduce(
            (n, c) => n + c.s.pages * 48e3 * 8,
            0
          ) / 1048576,
          highLoad: cost > 850 || Date.now() < splitUntil || channels.size >= 4,
          masterVolume,
          correction: correction.status,
          policy: correction.suspended ? "manual" : policy,
          videoError,
          viewer: relay ? {
            ...relay.stats,
            outputDelay: relay.outputDelay,
            key: relay.key,
            selecting: relay.selecting,
            playing: relay.playing,
            delay: relay.delay
          } : null,
          session,
          mode,
          route,
          ref,
          sources: Array.from(channels.values(), ({ s: s2, wave }) => {
            if (d.compact) return { ...s2, history: void 0 };
            return wave ? { ...s2, wave: Array.from(wave) } : s2;
          }),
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
