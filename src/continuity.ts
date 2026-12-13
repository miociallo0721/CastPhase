// Keep the committed tap separate from tentative observations and playback state.
export class Continuity {
  value?: number;
  last = 0;
  private pending?: number;
  private repeats = 0;
  private history: { t: number; v: number }[] = [];
  drift: number | null = null;
  clearEvidence() {
    this.pending = undefined;
    this.repeats = 0;
    this.history = [];
    this.drift = null;
  }
  accept(t: number, v: number | undefined, visual: boolean) {
    const tolerance = visual ? 110 : 22;
    if (v == null || !Number.isFinite(v) || Math.abs(v) > 180000) {
      this.pending = undefined;
      this.repeats = 0;
      return false;
    }
    const jump =
      this.value != null && Math.abs(this.value - v) > (visual ? 300 : 180);
    if (jump) {
      if (this.pending == null || Math.abs(this.pending - v) > tolerance)
        this.repeats = 0;
      this.pending = v;
      // A replacement (e.g. a short replay) must survive several independent checks.
      if (++this.repeats < 4) return false;
      this.clearEvidence();
    }
    this.pending = undefined;
    this.repeats = 0;
    if (t - this.last > 5000) this.clearEvidence();
    const h = this.history;
    h.push({ t, v });
    if (h.length > 24) h.shift();
    if (h.length >= 6 && !visual) {
      const slopes: number[] = [];
      for (let i = 0; i < h.length; i++)
        for (let j = i + 1; j < h.length; j++) {
          const dt = h[j].t - h[i].t;
          if (dt >= 3500) slopes.push((1000 * (h[j].v - h[i].v)) / dt);
        }
      if (slopes.length) {
        slopes.sort((a, b) => a - b);
        this.drift = slopes[slopes.length >> 1];
      }
    }
    const delta = v - (this.value ?? v);
    const advance = (this.drift ?? 0) * Math.min(2, (t - this.last) / 1000);
    if (this.value == null || jump || Math.abs(delta) > tolerance || visual)
      this.value = v;
    else if (Math.abs(delta) > 1)
      this.value += delta * 0.45 + Math.max(-3, Math.min(3, advance)) * 0.55;
    this.last = t;
    return true;
  }
}
export function condition(s: any, now: number, picture = 0) {
  if (s.interrupted || s.conflict) return "attention";
  if (!s.auto) return "manual";
  if (s.stable) {
    if (s.ms + picture < -80 || s.ms + picture > 180000) return "attention";
    return Math.abs(s.target - s.applied) > 1 ? "matching" : "locked";
  }
  if (s.confirmedAt)
    return now - s.confirmedAt > 60000 ? "attention" : "holding";
  return now - s.startedAt > 60000 ? "attention" : "matching";
}
