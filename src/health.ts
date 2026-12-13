import type { Stamp } from "./evidence";
export type Check =
  | (Stamp & { pending: true; start: number; floor: number })
  | {
      pending: false;
      at: number;
      residual?: number;
      epoch?: number;
      request?: number;
      watermarks?: number[];
    };
export type Health =
  | "idle"
  | "pairing"
  | "acquiring"
  | "buffering"
  | "locked"
  | "grace"
  | "holding"
  | "correcting"
  | "verifying"
  | "manual"
  | "interrupted"
  | "conflict"
  | "attention";
export type Reading = {
  id: number;
  interrupted?: boolean;
  conflict?: boolean;
  auto: boolean;
  stable?: boolean;
  recentLock?: boolean;
  evidenceLimit?: number;
  activityAt?: number;
  startedAt: number;
  confirmedAt: number;
  ms?: number | null;
  signed: number;
  target: number;
  applied: number;
  trim: number;
  available: number;
  fading?: boolean;
  check?: Check | null;
  audio?: { valid: boolean; score: number } | null;
  video?: { valid: boolean; score: number } | null;
  t?: number;
  visual?: boolean;
  signal?: string;
};
type Context = {
  now: number;
  ref: number;
  picture: number;
  running: boolean;
  correcting: boolean;
  verifying: boolean;
  attention: boolean;
  loading: boolean;
  videoOnly: boolean;
  clock: number;
};
const priority: Health[] = [
  "interrupted",
  "conflict",
  "attention",
  "correcting",
  "verifying",
  "buffering",
  "holding",
  "acquiring",
  "manual",
  "grace",
  "locked",
  "pairing",
  "idle",
];
// A split rotation may take longer than the normal refresh period.
// Only an uninterrupted, active pair can use the extended deadline.
export function evidenceLimit(
  s: Reading,
  ref: Reading | undefined,
  now: number,
) {
  return ref &&
    now - (ref.activityAt ?? 0) < 1000 &&
    now - (s.activityAt ?? 0) < 1000
    ? Math.max(5500, Math.min(12000, s.evidenceLimit ?? 5500))
    : 5500;
}
export function sessionHealth(rows: Reading[], c: Context) {
  const missing = (s: Reading) =>
    !c.running || s.interrupted || c.clock - (s.t ?? -1) > 50;
  const ref = rows.find((s) => s.id === c.ref);
  const offline = !ref || missing(ref);
  const checking = rows.some((s) => s.check?.pending);
  const states = rows.map((s) => {
    const reference = s === ref;
    const evidenceAge = s.confirmedAt
      ? Math.max(0, c.now - s.confirmedAt)
      : null;
    const confirmed =
      !!s.stable &&
      Number.isFinite(s.ms) &&
      evidenceAge !== null &&
      evidenceAge <= evidenceLimit(s, ref, c.now) &&
      !s.conflict &&
      !offline &&
      !missing(s);
    const executed = !s.fading && Math.abs(s.target - s.applied) <= 1;
    const residual = confirmed
      ? s.ms! + c.picture - s.applied + (s.auto ? s.trim : 0)
      : null;
    const limit = s.audio?.valid ? 80 : 150;
    function state(): Health | "reference" {
      if (offline || missing(s)) return "interrupted";
      if (s.conflict) return "conflict";
      if (c.correcting) return "correcting";
      if (checking || c.verifying) return "verifying";
      if (c.attention) return "attention";
      if (c.loading || s.target > s.available * 1000) return "buffering";
      if (reference) return executed ? "reference" : "correcting";
      if (!s.auto) return "manual";
      if (c.videoOnly && [s.signal, ref?.signal].includes("black"))
        return "attention";
      // A missing observation does not invalidate an already executed lock.
      // Never use grace to authorize player commands or refresh evidence.
      if (
        !confirmed &&
        s.recentLock &&
        executed &&
        evidenceAge !== null &&
        evidenceAge <= 2800 &&
        (s.ms == null || Math.abs(s.ms - s.signed) <= 20) &&
        Math.abs(s.signed + c.picture - s.applied + s.trim) <= 80
      )
        return "grace";
      if (!confirmed)
        return c.now - (s.confirmedAt || s.startedAt) > 60000
          ? "attention"
          : s.confirmedAt
            ? "holding"
            : "acquiring";
      if (!executed) return "correcting";
      if (
        s.ms! + c.picture < -80 ||
        s.ms! + c.picture > 180000 ||
        residual === null ||
        Math.abs(residual) > limit
      )
        return "attention";
      return "locked";
    }
    return {
      condition: state(),
      confirmed,
      executed,
      residual,
      evidenceAge,
      committed: s.confirmedAt ? s.signed : null,
      confidence: confirmed
        ? ((s.audio?.valid ? s.audio.score : s.video?.score) ?? null)
        : null,
    };
  });
  const health: Health =
    priority.find((p) => states.some((s) => s.condition === p)) ??
    (rows.length ? "pairing" : "idle");
  return { health, states };
}
export const labels: Record<Health | "reference", [string, string]> = {
  idle: ["neutral", "Idle|空闲|待機"],
  pairing: ["analysis", "Pairing|等待配对|接続待ち"],
  reference: ["reference", "Reference|参考|基準"],
  acquiring: ["analysis", "Matching…|匹配中…|照合中…"],
  buffering: ["warning", "Buffering|缓冲中|蓄積中"],
  locked: ["success", "Locked|已锁定|同期中"],
  grace: [
    "neutral",
    "Recent lock · rechecking|上次已同步 · 复核中|直前の同期を再確認中",
  ],
  holding: ["warning", "Holding delay|保持上次延迟|遅延維持"],
  correcting: ["warning", "Correcting|校正中|調整中"],
  verifying: ["analysis", "Verifying|复核中|確認中"],
  manual: ["neutral", "Manual|手动|手動"],
  interrupted: ["error", "Interrupted|信号中断|中断"],
  conflict: ["warning", "Conflict|证据冲突|不一致"],
  attention: ["warning", "Check sources|请检查来源|入力を確認"],
};
