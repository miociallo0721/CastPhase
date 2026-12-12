type State = {
  phase: string;
  until?: number;
  seekable?: boolean;
  rate?: number;
  rewind?: number;
  encrypted?: boolean;
};
export class Correction {
  allowed = false;
  status: State = { phase: "idle" };
  private key = "";
  private tab = 0;
  private active = false;
  private next = 0;
  private last = 0;
  private attempts = 0;
  private id = 0;
  get suspended() {
    return this.blocked;
  }
  private blocked = false;
  private checking = false;
  private send(action: string, seconds = 0): Promise<State> {
    return chrome.runtime.sendMessage({
      to: "player",
      action,
      key: this.key,
      tab: this.tab,
      seconds,
    });
  }
  get running() {
    return this.active;
  }
  cancel() {
    if (this.key) void this.send("cancel").catch(() => {});
    this.key = "";
    this.status = { phase: "idle" };
    this.allowed = this.active = this.blocked = this.checking = false;
    this.attempts = this.next = this.last = 0;
  }
  async start(tab: number, id: number, ms: number, action: string) {
    if (this.active || !Number.isFinite(ms) || ms <= 0 || ms > 180000) return;
    this.tab = tab;
    this.id = id;
    const key = (this.key = crypto.randomUUID());
    this.active = true;
    this.status = { phase: "checking" };
    this.last = Date.now();
    try {
      const response = await this.send(action, ms / 1000);
      if (this.key !== key) {
        void chrome.runtime
          .sendMessage({ to: "player", action: "cancel", key, tab, seconds: 0 })
          .catch(() => {});
        return;
      }
      this.status = response;
      this.active = ["pause", "seek", "slow"].includes(response.phase);
      if (this.active) {
        this.attempts++;
        this.blocked = false;
      } else if (action !== "probe") this.blocked = true;
    } catch {
      if (this.key === key) this.fail("permission");
    }
  }
  private fail(phase: string) {
    this.status = { ...this.status, phase };
    this.blocked = true;
    this.active = false;
  }
  async poll() {
    if (!this.active || this.checking || this.status.phase === "checking")
      return false;
    const key = this.key;
    this.checking = true;
    try {
      const result = await this.send("poll");
      if (this.key !== key) return false;
      this.status = { ...this.status, ...result };
      if (["pause", "seek", "slow", "verify"].includes(result.phase))
        return false;
      this.active = false;
      this.next = Date.now() + 6500;
      if (result.phase !== "done") this.blocked = true;
      return true;
    } catch {
      if (key === this.key) {
        this.fail("permission");
        return true;
      }
      return false;
    } finally {
      if (key === this.key) this.checking = false;
    }
  }
  consider(tab: number, id: number, ms: number) {
    if (this.active || !this.allowed || this.blocked || !Number.isFinite(ms))
      return;
    if (ms >= -80) {
      if (this.status.phase === "done") this.status = { phase: "idle" };
      if (Date.now() - this.last > 45000) this.attempts = 0;
      return;
    }
    if (Date.now() < this.next) return;
    if (this.attempts >= 2 && this.id === id) {
      this.fail("caught");
      return;
    }
    void this.start(tab, id, -ms, "auto");
  }
}
