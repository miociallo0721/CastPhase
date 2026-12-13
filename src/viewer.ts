import { locateTile } from "./identity";
import { labels, type Health } from "./health";
import { Relay } from "./relay";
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
const [key, requested] = location.hash.slice(1).split(":");
const channel = new BroadcastChannel("castphase-" + key);
let local: Relay | undefined, stream: MediaStream | undefined;
const pick = document.createElement("button");
const probe = document.createElement("canvas");
probe.width = 16;
probe.height = 9;
const pixels = probe.getContext("2d", { willReadFrequently: true })!;
let lastVisible = 0,
  lastProbe = 0;
let health: Health = "verifying";
let selecting = !!requested;
function release() {
  stream?.getTracks().forEach((track) => track.stop());
  local?.close("");
  pick.remove();
}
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
  heartbeat = Date.now(),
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
  release();
  clearInterval(tick);
  clearInterval(report);
  if (decoder?.state === "configured") decoder.close();
  frames.length = 0;
  g.clearRect(0, 0, canvas.width, canvas.height);
  channel.postMessage({ type: "close", reason });
  channel.close();
  label.textContent =
    reason === "source"
      ? t(
          "Cannot verify the picture. Share the original picture tab.|无法核验，请共享原画面标签页。|元の映像タブを確認できません。",
        )
      : reason === "cancelled"
        ? t(
            "Sharing cancelled or denied|已取消或未授权共享|共有をキャンセルしました",
          )
        : reason === "tab-only"
          ? t(
              "Only browser tabs are supported|只能共享浏览器标签页|ブラウザタブのみ対応",
            )
          : reason
            ? t("Video unavailable|画面不可用|映像を利用できません") +
              " · " +
              reason
            : t("Stopped|已停止|停止");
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
            if (!ended && Date.now() - frame.timestamp / 1000 >= delay) {
              if (requested && Date.now() - lastProbe >= 400) {
                lastProbe = Date.now();
                pixels.drawImage(frame, 0, 0, 16, 9);
                if (
                  pixels
                    .getImageData(0, 0, 16, 9)
                    .data.some((v, i) => i % 4 !== 3 && v >= 14)
                )
                  lastVisible = lastProbe;
                else if (lastProbe - lastVisible > 2000) return stop("black");
                else if (!playing) return;
              }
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
  if (
    (requested && Date.now() - heartbeat > 8000) ||
    (!selecting && Date.now() - last > 6000)
  ) {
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
  if (!selecting)
    label.textContent =
      (playing
        ? t(health === "locked" ? "In sync|已同步|同期済み" : labels[health][1])
        : t("Video ready in|画面缓存剩余|映像準備まで")) +
      " · " +
      ((playing ? measured : delay - queued) / 1000).toFixed(2) +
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
    delay,
    queued,
    bytes,
    playing,
    renderedAt,
    measured,
  });
}, 200);
window.addEventListener("pagehide", () => stop(""));
async function checkTab(
  video: HTMLVideoElement,
  alternate = false,
): Promise<boolean> {
  const proof = await chrome.runtime.sendMessage({ to: "identify", alternate });
  if (!proof?.size) return false;
  const [w, h, x, y, width, height] = proof.size;
  const canvas = document.createElement("canvas");
  canvas.width = 80;
  canvas.height = 32;
  const read = canvas.getContext("2d", { willReadFrequently: true })!;
  read.imageSmoothingEnabled = false;
  const sample = (fit = false) => {
    const vw = video.videoWidth,
      vh = video.videoHeight;
    const scale = Math.min(vw / w, vh / h);
    const sx = fit ? scale : vw / w,
      sy = fit ? scale : vh / h;
    read.drawImage(
      video,
      (x - width / 8) * sx + (vw - w * sx) / 2,
      (y - height / 2) * sy + (vh - h * sy) / 2,
      width * sx * 1.25,
      height * sy * 2,
      0,
      0,
      80,
      32,
    );
    return locateTile(read.getImageData(0, 0, 80, 32).data, proof.bits);
  };
  const visible = () =>
    sample() ||
    (video.videoWidth * h !== video.videoHeight * w && sample(true));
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
  // The pointer or a player overlay may obscure the first position.
  if (!found) return alternate ? false : checkTab(video, true);
  for (let i = 0; i < 20 && !ended; i++) {
    await new Promise((resolve) => setTimeout(resolve, 60));
    if (!visible()) return true;
  }
  return false;
}
if (selecting) {
  label.textContent = t(
    "Share the original picture tab only|请选择原画面所在的标签页|元映像のタブを選択してください",
  );
  pick.textContent = t("Select picture tab|选择画面标签页|映像タブを選択");
  full.before(pick);
  pick.onclick = async () => {
    pick.disabled = true;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: "browser",
          width: { max: 3840 },
          height: { max: 2160 },
          frameRate: { max: 60 },
        },
        audio: false,
        selfBrowserSurface: "exclude",
        monitorTypeSurfaces: "exclude",
        surfaceSwitching: "exclude",
      } as DisplayMediaStreamOptions);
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
        "Verifying picture tab|正在核验画面标签页|映像タブを確認中",
      );
      if (!(await checkTab(video))) return stop("source");
      if (ended) return;
      local = new Relay(key, video, Number(requested), stop, () => {});
      selecting = false;
      pick.remove();
      channel.postMessage({ type: "open" });
    } catch {
      stop("cancelled");
    }
  };
} else channel.postMessage({ type: "open" });
