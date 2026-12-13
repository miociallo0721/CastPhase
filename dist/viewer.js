"use strict";
(() => {
  // src/viewer.ts
  var canvas = document.querySelector("canvas");
  var g = canvas.getContext("2d");
  var label = document.querySelector("output");
  var lang = localStorage.lang ?? (navigator.language.startsWith("zh") ? "1" : navigator.language.startsWith("ja") ? "2" : "0");
  var t = (s) => s.split("|")[lang];
  var channel = new BroadcastChannel("castphase-" + location.hash.slice(1));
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
    clearInterval(tick);
    clearInterval(report);
    if (decoder?.state === "configured") decoder.close();
    frames.length = 0;
    g.clearRect(0, 0, canvas.width, canvas.height);
    channel.postMessage({ type: "close", reason });
    channel.close();
    label.textContent = reason ? t("Video unavailable|\u753B\u9762\u4E0D\u53EF\u7528|\u6620\u50CF\u3092\u5229\u7528\u3067\u304D\u307E\u305B\u3093") + " \xB7 " + reason : t("Stopped|\u5DF2\u505C\u6B62|\u505C\u6B62");
  }
  channel.onmessage = ({ data }) => {
    if (ended) return;
    last = Date.now();
    if (data.type === "ended") {
      stop(data.reason);
      return;
    }
    try {
      if (data.type === "config") {
        canvas.width = data.width;
        canvas.height = data.height;
        delay = data.delay;
        limit = data.limit;
        maxFrames = data.frames;
        decoder = new VideoDecoder({
          output(frame) {
            try {
              if (!ended) {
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
    if (Date.now() - last > 6e3) {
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
    label.textContent = (playing ? t("Delayed video|\u5EF6\u8FDF\u753B\u9762|\u9045\u5EF6\u6620\u50CF") : t("Buffering|\u7F13\u51B2\u4E2D|\u84C4\u7A4D\u4E2D")) + " \xB7 " + ((playing ? delay : delay - queued) / 1e3).toFixed(2) + " s \xB7 " + canvas.width + "\xD7" + canvas.height + " \xB7 " + (bytes / 1048576).toFixed(1) + " MiB \xB7 " + fps + " fps";
    channel.postMessage({
      type: "progress",
      queued,
      bytes,
      playing,
      renderedAt,
      measured
    });
  }, 200);
  window.addEventListener("pagehide", () => stop(""));
  channel.postMessage({ type: "open" });
})();
