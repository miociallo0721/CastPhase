// Only the explicitly opened extension viewer receives video. No storage or network.
export class Relay {
  private channel: BroadcastChannel;
  private encoder?: VideoEncoder;
  private timer = 0;
  private last = Date.now();
  private frames = 0;
  private closed = false;
  playing = false;
  stats = { queued: 0, bytes: 0, skipped: 0, width: 0, height: 0 };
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
      if (data.type === "open" && !this.encoder) this.start();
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
      if (Date.now() - this.last > 8000) this.end("timeout");
    }, 1000);
  }
  private start() {
    const width = (this.stats.width = this.video.videoWidth & ~1),
      height = (this.stats.height = this.video.videoHeight & ~1);
    this.channel.postMessage({
      type: "config",
      width,
      height,
      delay: this.delay,
    });
    try {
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
      this.encoder.configure({
        codec: "vp8",
        width,
        height,
        framerate: 25,
        bitrate: 3000000,
        latencyMode: "realtime",
      });
      clearInterval(this.timer);
      this.timer = window.setInterval(() => {
        if (Date.now() - this.last > 6500) {
          this.end("timeout");
          return;
        }
        const encoder = this.encoder!;
        if (encoder.encodeQueueSize > 3 || this.video.readyState < 2) {
          this.stats.skipped++;
          return;
        }
        try {
          const frame = new VideoFrame(this.video, {
            timestamp: Date.now() * 1000,
          });
          try {
            encoder.encode(frame, { keyFrame: this.frames++ % 50 === 0 });
          } finally {
            frame.close();
          }
        } catch {
          this.end("codec");
        }
      }, 40);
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
