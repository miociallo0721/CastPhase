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
  function markPicture(bits, id, alternate) {
    if (!bits.length) {
      document.getElementById(id)?.remove();
      return;
    }
    const tile = document.createElement("canvas");
    tile.id = id;
    tile.width = 128;
    tile.height = 32;
    tile.style.cssText = "all:initial!important;position:fixed!important;left:0!important;top:0!important;width:128px!important;height:32px!important;pointer-events:none!important;z-index:2147483647!important";
    const x = Math.max(0, Math.floor((innerWidth - 128) / 2));
    const y = Math.max(
      0,
      Math.floor((innerHeight - 32) * (alternate ? 0.72 : 0.28))
    );
    tile.style.setProperty("left", x + "px", "important");
    tile.style.setProperty("top", y + "px", "important");
    const g = tile.getContext("2d");
    bits.forEach((bit, i) => {
      g.fillStyle = bit ? "white" : "black";
      g.fillRect(i % 16 * 8, Math.floor(i / 16) * 8, 8, 8);
    });
    tile.popover = "manual";
    (document.fullscreenElement ?? document.documentElement).append(tile);
    tile.showPopover();
    setTimeout(() => tile.remove(), 2500);
    const rect = tile.getBoundingClientRect();
    return [innerWidth, innerHeight, rect.x, rect.y, rect.width, rect.height];
  }
  var init_identity = __esm({
    "src/identity.ts"() {
      "use strict";
    }
  });

  // src/native.ts
  function controlPlayer(action, key, seconds) {
    const world = globalThis;
    const job = world.castPhaseTask;
    if (action === "cancel") {
      if (job?.key === key) {
        job.stop();
        delete world.castPhaseTask;
      }
      return { phase: "idle" };
    }
    if (action === "poll")
      return job?.key === key ? {
        phase: job.phase,
        until: job.until,
        retainedMs: job.retainedMs,
        errorMs: job.errorMs,
        measurement: job.measurement,
        recovery: job.recovery
      } : { phase: "lost" };
    const media = Array.from(
      document.querySelectorAll("video,audio")
    ).filter((e) => !e.paused && !e.ended && e.readyState >= 2);
    const videos = media.filter((e) => e.tagName === "VIDEO");
    const candidates = videos.length ? videos : media;
    if (candidates.length !== 1)
      return { phase: candidates.length ? "ambiguous" : "missing" };
    const el = candidates[0], rate = el.playbackRate, start = el.currentTime;
    const ranges = Array.from({ length: el.seekable.length }, (_, i) => [
      el.seekable.start(i),
      el.seekable.end(i)
    ]);
    const target = start - seconds * rate;
    const seekable = ranges.some(([a, b]) => a <= target && target <= b);
    const caps = {
      seekable,
      rate,
      rewind: ranges.reduce(
        (n, [a, b]) => a <= start && b >= start ? Math.max(n, start - a) : n,
        0
      ),
      encrypted: !!el.mediaKeys
    };
    if (action === "probe") return { phase: "ready", ...caps };
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 180 || rate <= 0 || el.seeking)
      return { phase: "unavailable", ...caps };
    if (job && ["pause", "slow", "seek", "verify"].includes(job.phase))
      return { phase: "busy", ...caps };
    const method = action === "auto" ? seconds <= 0.65 && rate === 1 ? "slow" : seekable ? "seek" : "pause" : action;
    if (method === "seek" && !seekable) return { phase: "noDvr", ...caps };
    if (method === "slow" && (seconds > 1 || rate !== 1))
      return { phase: "noRate", ...caps };
    const duration = method === "slow" ? seconds * 2e4 : method === "pause" ? seconds * 1e3 : 0;
    let owned = true, ownedRate = 0, paused = false;
    const begun = performance.now();
    const state = {
      key,
      phase: method,
      until: Date.now() + duration,
      stop: () => finish("cancelled")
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
    let timer = 0, recoveryEnd = 0;
    let userChanged = false, seenSeek = false, ownPause = method === "pause";
    function changed() {
      userChanged = true;
      paused = false;
      state.measurement = "external";
      finish("interrupted");
    }
    function onSeeking() {
      if (method === "seek" && !seenSeek && !recoveryEnd && Math.abs(el.currentTime - target) < 0.3) {
        seenSeek = true;
        return;
      }
      if (method === "seek" && el.currentTime >= start + (performance.now() - begun) / 1e3 * rate - seconds * rate * 0.55) {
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
      ended: lost
    };
    for (const [name, handler] of Object.entries(handlers))
      el.addEventListener(name, handler);
    window.addEventListener?.("pagehide", lost);
    function finish(result) {
      if (!owned) return;
      owned = false;
      clearInterval(timer);
      for (const [name, handler] of Object.entries(handlers))
        el.removeEventListener(name, handler);
      window.removeEventListener?.("pagehide", lost);
      state.stop = () => {
      };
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
      if (el.playbackRate !== (ownedRate || rate) || !paused && el.paused) {
        changed();
        return;
      }
      if (state.phase === "pause" && !el.paused) {
        finish("interrupted");
        return;
      }
      if (state.phase === "slow" && (el.paused || el.playbackRate !== 0.95 || el.seeking)) {
        finish("interrupted");
        return;
      }
      if (recoveryEnd && (el.paused || el.seeking || el.playbackRate !== ownedRate || el.readyState < 2)) {
        finish("interrupted");
        return;
      }
      if (elapsed >= duration && state.phase !== "verify") {
        state.phase = "verify";
        restore();
      }
      if (elapsed < duration + 2100) return;
      if (el.seeking || el.readyState < 2) {
        if (elapsed >= duration + 6e3) finish("timeout");
        return;
      }
      const retained = (start + elapsed / 1e3 * rate - el.currentTime) / rate;
      state.retainedMs = Math.round(retained * 1e3);
      const excess = retained - seconds;
      state.errorMs = Math.round(excess * 1e3);
      state.measurement = retained < seconds * 0.55 ? "caught" : excess > 0.08 ? "over" : excess < -0.08 ? "under" : "within";
      if (recoveryEnd) {
        if (elapsed < recoveryEnd && excess > 0.04) return;
      } else if (!userChanged && action === "auto" && method === "seek" && rate === 1 && el.playbackRate === rate && !el.paused && !el.seeking && el.readyState >= 3 && excess > 0.1 && excess <= 0.6) {
        try {
          el.playbackRate = 1.05;
          if (el.playbackRate === 1.05) {
            ownedRate = 1.05;
            state.recovery = true;
            recoveryEnd = elapsed + Math.min(11e3, (excess - 0.04) * 2e4);
            state.until = Date.now() + recoveryEnd - elapsed;
            return;
          }
        } catch {
          finish("noRate");
          return;
        }
      }
      finish(
        el.paused || el.seeking ? "interrupted" : retained < seconds * 0.55 ? "caught" : "done"
      );
    }, 100);
    return { phase: method, until: state.until, ...caps };
  }
  var init_native = __esm({
    "src/native.ts"() {
      "use strict";
    }
  });

  // src/background.ts
  var require_background = __commonJS({
    "src/background.ts"() {
      init_identity();
      init_native();
      var url = chrome.runtime.getURL;
      var send = (d) => chrome.runtime.sendMessage({ ...d, to: "engine" });
      var starting;
      async function run(d) {
        if (d.cmd === "list") {
          const tabs = await chrome.tabs.query({ audible: true });
          for (const capture of await chrome.tabCapture.getCapturedTabs()) {
            if (capture.status === "active" && !tabs.some((t) => t.id === capture.tabId)) {
              const tab = await chrome.tabs.get(capture.tabId).catch(() => null);
              if (tab) tabs.push(tab);
            }
          }
          return tabs.filter((tab) => tab.id && (!tab.url || /^https?:/.test(tab.url))).map((tab) => ({
            id: tab.id,
            title: tab.title,
            active: tab.active,
            muted: tab.mutedInfo?.muted,
            url: tab.url ? new URL(tab.url).origin : void 0
          }));
        }
        if (d.cmd === "visit" && Number.isInteger(d.id)) {
          const tab = await chrome.tabs.get(d.id);
          if (!tab.audible && !(await chrome.tabCapture.getCapturedTabs()).some(
            (t) => t.tabId === d.id && t.status === "active"
          ))
            throw Error("Tab no longer audible");
          await chrome.windows.update(tab.windowId, { focused: true });
          await chrome.tabs.update(d.id, { active: true });
          return { ok: true };
        }
        const exists = (await chrome.runtime.getContexts({
          contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT]
        })).length;
        if (d.cmd === "add") {
          const [tab] = await chrome.tabs.query({
            active: true,
            lastFocusedWindow: true
          });
          if (!tab?.id || !/^https?:/.test(tab.url ?? ""))
            throw Error("Open CastPhase on a media tab");
          if (!exists)
            await (starting ??= chrome.offscreen.createDocument({
              url: "engine.html",
              reasons: [
                chrome.offscreen.Reason.USER_MEDIA,
                chrome.offscreen.Reason.WORKERS
              ],
              justification: "Mix authorized tab streams and analyze local fingerprints"
            }).finally(() => starting = void 0));
          if (d.hd) {
            const results = await chrome.scripting.executeScript({
              target: { tabId: tab.id },
              func: () => [
                Math.ceil(innerWidth * devicePixelRatio),
                Math.ceil(innerHeight * devicePixelRatio)
              ]
            }).catch(() => []);
            d.viewport = results[0]?.result;
          }
          const token = await chrome.tabCapture.getMediaStreamId({
            targetTabId: tab.id
          });
          return send({
            ...d,
            id: tab.id,
            title: tab.title,
            site: new URL(tab.url).hostname,
            token
          });
        }
        if (!exists) return { sources: [] };
        if (d.cmd === "viewer") {
          const state = await send(d);
          if (!state.error)
            try {
              await chrome.windows.create({
                url: url(
                  "viewer.html#" + state.viewer.key + (state.viewer.selecting ? ":" + state.viewer.delay : "")
                ),
                type: "popup",
                width: 1e3,
                height: 640
              });
            } catch (e) {
              await send({ cmd: "endViewer" });
              throw e;
            }
          return state;
        }
        return send(d);
      }
      chrome.runtime.onMessage.addListener((d, s, reply) => {
        if (d?.to === "identify" && s.id === chrome.runtime.id && s.url?.startsWith(url("viewer.html#"))) {
          void (async () => {
            const state = await send({ cmd: "get" });
            const key = state.viewer?.key;
            if (!key || !state.viewer.selecting || s.url !== url("viewer.html#" + key + ":" + state.viewer.delay))
              return null;
            const bits = d.clear ? [] : Array.from(crypto.getRandomValues(new Uint8Array(64)), (n) => n & 1);
            const [result] = await chrome.scripting.executeScript({
              target: { tabId: state.ref },
              func: markPicture,
              args: [bits, "castphase-" + key, !!d.alternate]
            });
            return { bits, size: result?.result };
          })().then(reply, () => reply(null));
          return true;
        }
        if (d?.to === "badge" && s.id === chrome.runtime.id && s.url === url("engine.html")) {
          const entry = {
            locked: ["\u2713", "#277553"],
            attention: ["!", "#995100"],
            grace: ["\u2026", "#595365"],
            holding: ["\u2161", "#795D31"],
            acquiring: ["\u2026", "#506BA6"],
            verifying: ["?", "#506BA6"],
            correcting: ["\u2194", "#995100"],
            buffering: ["\u2026", "#995100"],
            interrupted: ["!", "#B83B4B"],
            conflict: ["!", "#995100"],
            manual: ["M", "#595365"],
            pairing: ["1", "#506BA6"]
          };
          const [text, color] = entry[d.state] ?? ["", "#506BA6"];
          Promise.all([
            chrome.action.setBadgeBackgroundColor({ color }),
            chrome.action.setBadgeText({ text })
          ]).then(() => reply(true));
          return true;
        }
        if (d?.to === "player" && s.id === chrome.runtime.id && s.url === url("engine.html") && Number.isInteger(d.tab)) {
          chrome.scripting.executeScript({
            target: { tabId: d.tab },
            func: controlPlayer,
            args: [d.action, d.key, d.seconds]
          }).then(
            (results) => reply(results[0]?.result ?? { phase: "missing" }),
            () => reply({ phase: "permission" })
          );
          return true;
        }
        if (s.id !== chrome.runtime.id || !s.url?.startsWith(url("index.html")) || d?.to !== "host")
          return;
        run(d).then(reply, (e) => reply({ error: String(e) }));
        return true;
      });
      chrome.tabs.onRemoved.addListener((id) => {
        send({ cmd: "remove", id }).catch(() => {
        });
      });
      chrome.tabs.onUpdated.addListener((id, c) => {
        if (c.status === "complete" || c.title)
          chrome.tabCapture.getCapturedTabs().then(async (captures) => {
            if (!captures.some((c2) => c2.tabId === id && c2.status === "active"))
              return;
            const tab = await chrome.tabs.get(id);
            if (tab.url && /^https?:/.test(tab.url))
              return send({
                cmd: "metadata",
                id,
                title: tab.title,
                site: new URL(tab.url).hostname
              });
          }).catch(() => {
          });
        if (c.status === "loading") send({ cmd: "navigation", id }).catch(() => {
        });
      });
    }
  });
  require_background();
})();
