import { budget } from "./video";
// A single picture must accommodate the latest arriving automatic track.
// A missing observation must never be mistaken for spare buffer.
export function requiredDelay(
  rows: {
    auto: boolean;
    confirmed?: boolean;
    signed: number;
    request?: number;
  }[],
  request: number,
) {
  let lag = -Infinity,
    fresh = false;
  for (const row of rows) {
    if (!row.auto) continue;
    if (!row.confirmed) return;
    fresh ||= row.request === request;
    lag = Math.max(lag, -row.signed);
  }
  return fresh ? lag : undefined;
}
// Only the explicitly opened extension viewer receives video. No storage or network.
export class Relay {
  readonly key = crypto.randomUUID();
  selecting = false;
  private channel: BroadcastChannel;
  private encoder?: VideoEncoder;
  private timer = 0;
  private last = Date.now();
  private frames = 0;
  private closed = false;
  playing = false;
  displayedSince = 0;
  // Keep the last acknowledged tap until the decoder actually presents
  // a frame for the new delay. Initial buffering has no previous tap.
  outputDelay = 0;
  get holdAudio() {
    return (
      this.outputDelay > 0 &&
      (!this.playing || Date.now() - this.stats.renderedAt > 1000)
    );
  }
  private surplusSince = 0;
  private lastObservation = 0;
  private pending = false;
  private shortfalls = 0;
  private health = "";
  reportHealth(health: string) {
    if (!this.playing || this.health === health || this.closed) return;
    this.health = health;
    this.channel.postMessage({ type: "health", health });
  }
  follow(ms: number | undefined, now = Date.now()) {
    if (now - this.lastObservation > 5500)
      this.surplusSince = this.shortfalls = 0;
    this.lastObservation = now;
    if (
      !this.playing ||
      this.pending ||
      ms == null ||
      !Number.isFinite(ms) ||
      Math.abs(ms) > 180000
    ) {
      this.surplusSince = this.shortfalls = 0;
      return;
    }
    let delay: number;
    const growing = ms > this.delay + 80;
    if (growing) {
      this.surplusSince = 0;
      if (++this.shortfalls < 2) return;
      delay = Math.min(180000, Math.ceil(ms + 120));
    } else {
      this.shortfalls = 0;
      // Drain gradually through the decoder, retaining prediction headroom.
      const floor = Math.max(250, Math.ceil(ms + 160));
      if (this.delay - floor < 500) {
        this.surplusSince = 0;
        return;
      }
      this.surplusSince ||= now;
      if (now - this.surplusSince < 15000) return;
      const elapsed = now - this.surplusSince - 15000;
      const step = Math.min(160, 40 + 20 * Math.floor(elapsed / 1000));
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
    acceleration: "",
  };
  constructor(
    session: string,
    private video: HTMLVideoElement | undefined,
    public delay: number,
    private end: (reason: string) => void,
    ready: () => void,
  ) {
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
        if (
          data.playing &&
          data.renderedAt > 0 &&
          (!this.playing || this.pending)
        ) {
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
      if (Date.now() - this.last > 8000) this.end("timeout");
    }, 1000);
  }
  private async start() {
    const video = this.video!;
    const width = (this.stats.width = video.videoWidth & ~1),
      height = (this.stats.height = video.videoHeight & ~1);
    const fps = (this.stats.fps = Math.min(
      60,
      Math.max(
        1,
        Math.round(
          (video.srcObject as MediaStream).getVideoTracks()[0].getSettings()
            .frameRate || 30,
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
