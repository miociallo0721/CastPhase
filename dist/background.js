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
      return job?.key === key ? { phase: job.phase, until: job.until } : { phase: "lost" };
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
    let owned = true, changedRate = false, paused = false;
    const begun = performance.now();
    const state = {
      key,
      phase: method,
      until: Date.now() + duration,
      stop: () => finish("cancelled")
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
    function finish(result) {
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
      if (state.phase === "slow" && (el.paused || el.playbackRate !== 0.95 || el.seeking)) {
        finish("interrupted");
        return;
      }
      if (elapsed >= duration && state.phase !== "verify") {
        state.phase = "verify";
        restore();
      }
      if (elapsed < duration + 2100) return;
      if (el.seeking && elapsed < duration + 6e3) return;
      const retained = (start + elapsed / 1e3 * rate - el.currentTime) / rate;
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
      init_native();
      var url = chrome.runtime.getURL;
      var send = (d) => chrome.runtime.sendMessage({ ...d, to: "engine" });
      var starting;
      async function run(d) {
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
                url: url("viewer.html#" + state.session),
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
        if (c.status === "loading") send({ cmd: "navigation", id }).catch(() => {
        });
      });
    }
  });
  require_background();
})();
