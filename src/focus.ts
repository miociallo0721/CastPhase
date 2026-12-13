// Estimate coherent speech-band content. This is a spatial filter, not speaker identification.
export class Focus {
  private lo = 0;
  private hi = 0;
  private mid = 0;
  private side = 0;
  private voice = 1;
  private bed = 1;
  private a = 1;
  private b = 1;
  set(voice: number, bed: number) {
    this.a = voice;
    this.b = bed;
  }
  process(l: Float32Array, r: Float32Array) {
    if (this.voice === 1 && this.bed === 1 && this.a === 1 && this.b === 1)
      return;
    for (let i = 0; i < l.length; i++) {
      const m = (l[i] + r[i]) * 0.5,
        s = (l[i] - r[i]) * 0.5;
      // One-pole crossovers at 150 Hz and 4 kHz, 48 kHz context.
      this.lo += 0.01944 * (m - this.lo);
      this.hi += 0.4076 * (m - this.hi);
      const band = this.hi - this.lo;
      this.mid += 0.002 * (band * band - this.mid);
      this.side += 0.002 * (s * s - this.side);
      const center = (band * this.mid) / (this.mid + 2 * this.side + 1e-12);
      this.voice += (this.a - this.voice) * 0.003;
      this.bed += (this.b - this.bed) * 0.003;
      const cut = (this.voice - this.bed) * center;
      l[i] = l[i] * this.bed + cut;
      r[i] = r[i] * this.bed + cut;
    }
    if (Math.abs(this.voice - this.a) < 1e-6) this.voice = this.a;
    if (Math.abs(this.bed - this.b) < 1e-6) this.bed = this.b;
  }
}
