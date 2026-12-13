type State = {
  phase: string;
  requestedMs?: number;
  retainedMs?: number;
  errorMs?: number;
  measurement?: "within" | "over" | "under" | "caught" | "external";
  result?:
    | "verifying"
    | "aligned"
    | "partial"
    | "insufficient"
    | "inconclusive"
    | "interrupted"
    | "unavailable"
    | "caught";
  residual?: number;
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
  private deadline = 0;
  private verifyUntil = 0;
  get verifying() {
    return this.status.result === "verifying";
  }
  expire(now: number) {
    if (this.verifying && now > this.verifyUntil) {
      this.status.result = "inconclusive";
      this.blocked = true;
    }
  }
  observe(
    id: number,
    ms: number,
    applied: number,
    settled: boolean,
    limit: number,
  ) {
    if (!this.verifying || id !== this.id || !Number.isFinite(ms)) return;
    if (ms < -80) {
      this.status.result = "insufficient";
      this.status.residual = ms - applied;
      // Only an authorized loop may retry, after cooldown and a fresh match.
      this.blocked =
        !this.allowed ||
        this.attempts >= 2 ||
        this.status.measurement === "caught" ||
        this.status.measurement === "external";
    } else if (settled) {
      this.status.residual = ms - applied;
      if (Math.abs(ms - applied) > limit) {
        this.status.result = "inconclusive";
        this.blocked = true;
      } else
        this.status.result =
          this.status.measurement === "over" || ms > 80 ? "partial" : "aligned";
    }
  }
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
    if (action === "cancel")
      return chrome.runtime.sendMessage({
        to: "player",
        action,
        key: this.key,
        tab: this.tab,
        seconds,
      });
    let timer: ReturnType<typeof setTimeout>;
    const expired = new Promise<State>((_, reject) => {
      timer = setTimeout(() => reject(Error("timeout")), 4000);
    });
    return Promise.race([
      expired,
      chrome.runtime.sendMessage({
        to: "player",
        action,
        key: this.key,
        tab: this.tab,
        seconds,
      }),
    ]).finally(() => clearTimeout(timer));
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
    if (
      this.active ||
      this.verifying ||
      !Number.isFinite(ms) ||
      ms <= 0 ||
      ms > 180000
    )
      return;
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
      this.status = { ...response, requestedMs: ms };
      this.deadline = Math.max(Date.now(), response.until ?? 0) + 20000;
      this.active = ["pause", "seek", "slow"].includes(response.phase);
      if (this.active) {
        this.attempts++;
        this.blocked = false;
      } else if (action !== "probe" || response.phase !== "ready") {
        this.status.result = "unavailable";
        this.blocked = true;
      }
    } catch (e) {
      if (this.key === key)
        this.fail(
          e instanceof Error && e.message === "timeout"
            ? "timeout"
            : "permission",
        );
    }
  }
  private fail(phase: string) {
    if (this.key) void this.send("cancel").catch(() => {});
    this.status = {
      ...this.status,
      phase,
      result: phase === "caught" ? "caught" : "unavailable",
    };
    this.blocked = true;
    this.active = false;
  }
  async poll() {
    if (!this.active || this.checking || this.status.phase === "checking")
      return false;
    const key = this.key;
    this.checking = true;
    try {
      if (Date.now() > this.deadline) {
        this.fail("timeout");
        return true;
      }
      const result = await this.send("poll");
      if (this.key !== key) return false;
      this.status = { ...this.status, ...result };
      if (["pause", "seek", "slow", "verify"].includes(result.phase))
        return false;
      this.active = false;
      this.next = Date.now() + 6500;
      if (result.phase === "done") {
        this.status.result = "verifying";
        this.verifyUntil = Date.now() + 20000;
      } else {
        this.blocked = true;
        this.status.result =
          result.phase === "caught"
            ? "caught"
            : result.phase === "interrupted"
              ? "interrupted"
              : "unavailable";
        void this.send("cancel").catch(() => {});
      }
      return true;
    } catch (e) {
      if (key === this.key) {
        this.fail(
          e instanceof Error && e.message === "timeout"
            ? "timeout"
            : "permission",
        );
        return true;
      }
      return false;
    } finally {
      if (key === this.key) this.checking = false;
    }
  }
  consider(tab: number, id: number, ms: number) {
    if (
      this.active ||
      this.verifying ||
      !this.allowed ||
      this.blocked ||
      !Number.isFinite(ms)
    )
      return;
    if (ms >= -80) {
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
