export {};
const canvas = document.querySelector("canvas")!,
  g = canvas.getContext("2d")!,
  label = document.querySelector("output")!;
const lang =
  localStorage.lang ??
  (navigator.language.startsWith("zh")
    ? "1"
    : navigator.language.startsWith("ja")
      ? "2"
      : "0");
const t = (s: string) => s.split("|")[lang];
const channel = new BroadcastChannel("castphase-" + location.hash.slice(1));
let renderedAt = 0,
  measured = 0,
  displayed = 0,
  fps = 0,
  mark = performance.now();
let decoder: VideoDecoder | undefined,
  limit = 0,
  maxFrames = 0,
  delay = 0,
  bytes = 0,
  last = Date.now(),
  playing = false,
  ended = false;
const frames: EncodedVideoChunk[] = [];
const full = document.getElementById("full")!,
  closeButton = document.getElementById("close")!;
full.textContent = t("Full screen|全屏|全画面");
closeButton.textContent = t("Close|关闭|閉じる");
full.onclick = () => void canvas.requestFullscreen();
closeButton.onclick = () => window.close();
function stop(reason: string) {
  if (ended) return;
  ended = true;
  clearInterval(tick);
  clearInterval(report);
  if (decoder?.state === "configured") decoder.close();
  frames.length = 0;
  g.clearRect(0, 0, canvas.width, canvas.height);
  channel.postMessage({ type: "close", reason });
  channel.close();
  label.textContent = reason
    ? t("Video unavailable|画面不可用|映像を利用できません") + " · " + reason
    : t("Stopped|已停止|停止");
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
              measured = renderedAt - frame.timestamp / 1000;
              playing = true;
              displayed++;
            }
          } finally {
            frame.close();
          }
        },
        error: () => stop("decoder"),
      });
      decoder.configure({ codec: "vp8" });
    }
    if (data.type === "frame") {
      const chunk = new EncodedVideoChunk({
        type: data.key ? "key" : "delta",
        timestamp: data.timestamp,
        data: data.bytes,
      });
      frames.push(chunk);
      bytes += chunk.byteLength;
      if (bytes > limit || frames.length > maxFrames) stop("memory");
    }
  } catch {
    stop("codec");
  }
};
const tick = setInterval(() => {
  if (Date.now() - last > 6000) {
    stop("timeout");
    return;
  }
  while (
    decoder &&
    frames.length &&
    frames[0].timestamp / 1000 + delay <= Date.now() &&
    decoder.decodeQueueSize < 5
  ) {
    const frame = frames.shift()!;
    if (Date.now() - frame.timestamp / 1000 - delay > 1500) {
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
const report = setInterval(() => {
  if (performance.now() - mark >= 1000) {
    fps = Math.round((displayed * 1000) / (performance.now() - mark));
    displayed = 0;
    mark = performance.now();
  }
  const queued = frames.length
    ? Math.min(delay, Date.now() - frames[0].timestamp / 1000)
    : 0;
  label.textContent =
    (playing
      ? t("Delayed video|延迟画面|遅延映像")
      : t("Buffering|缓冲中|蓄積中")) +
    " · " +
    ((playing ? delay : delay - queued) / 1000).toFixed(2) +
    " s · " +
    canvas.width +
    "×" +
    canvas.height +
    " · " +
    (bytes / 1048576).toFixed(1) +
    " MiB · " +
    fps +
    " fps";
  channel.postMessage({
    type: "progress",
    queued,
    bytes,
    playing,
    renderedAt,
    measured,
  });
}, 200);
window.addEventListener("pagehide", () => stop(""));
channel.postMessage({ type: "open" });
