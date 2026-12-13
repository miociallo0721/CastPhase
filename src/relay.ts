import { budget } from "./video";
// Only the explicitly opened extension viewer receives video. No storage or network.
export class Relay {
  private channel: BroadcastChannel;
  private encoder?: VideoEncoder;
  private timer = 0;
  private last = Date.now();
  private frames = 0;
  private closed = false;
  playing = false;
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
    acceleration: "",
  };
  constructor(
    session: string,
    private video: HTMLVideoElement,
    public delay: number,
    private end: (reason: string) => void,
    ready: () => void,
  ) {
    this.channel = new BroadcastChannel("castphase-" + session);
    this.channel.onmessage = ({ data }) => {
      this.last = Date.now();
      if (data.type === "open" && !this.encoder) void this.start();
      if (data.type === "close") this.end(data.reason || "");
      if (data.type === "progress") {
        this.stats.queued = data.queued;
        this.stats.renderedAt = data.renderedAt;
        this.stats.measured = data.measured;
        this.stats.bytes = data.bytes;
        if (data.playing && !this.playing) {
          this.playing = true;
          ready();
        }
      }
    };
    this.timer = window.setInterval(() => {
      if (Date.now() - this.last > 8000) this.end("timeout");
    }, 1000);
  }
  private async start() {
    const width = (this.stats.width = this.video.videoWidth & ~1),
      height = (this.stats.height = this.video.videoHeight & ~1);
    const fps = (this.stats.fps = Math.min(
      60,
      Math.max(
        1,
        Math.round(
          (this.video.srcObject as MediaStream)
            .getVideoTracks()[0]
            .getSettings().frameRate || 30,
        ),
      ),
    ));
    const plan = budget(width, height, fps, this.delay);
    if (!plan.allowed) {
      this.end("memory");
      return;
    }
    this.stats.bitrate = plan.bitrate;
    this.stats.limit = plan.limit;
    try {
      const config: VideoEncoderConfig = {
        codec: "vp8",
        width,
        height,
        framerate: fps,
        bitrate: plan.bitrate,
        latencyMode: "realtime",
        hardwareAcceleration: "prefer-hardware",
      };
      if (!(await VideoEncoder.isConfigSupported(config)).supported)
        config.hardwareAcceleration = "no-preference";
      if (this.closed) return;
      this.stats.acceleration = config.hardwareAcceleration!;
      this.channel.postMessage({
        type: "config",
        width,
        height,
        delay: this.delay,
        ...plan,
        fps,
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
            bytes,
          });
        },
        error: () => this.end("codec"),
      });
      this.encoder.configure(config);
      let previous = -1,
        produced = Date.now(),
        overload = 0;
      clearInterval(this.timer);
      this.timer = window.setInterval(
        () => {
          if (Date.now() - this.last > 6500) {
            this.end("timeout");
            return;
          }
          const encoder = this.encoder!;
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
              timestamp: Date.now() * 1000,
            });
            try {
              encoder.encode(frame, {
                keyFrame: this.frames++ % (fps * 2) === 0,
              });
            } finally {
              frame.close();
            }
          } catch {
            this.end("codec");
          }
        },
        Math.floor(1000 / fps),
      );
    } catch {
      this.end("codec");
    }
  }
  close(reason: string) {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    if (this.encoder?.state === "configured") this.encoder.close();
    this.channel.postMessage({ type: "ended", reason });
    this.channel.close();
  }
}
