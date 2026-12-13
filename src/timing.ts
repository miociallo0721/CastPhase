export type Timing = {
  base: number;
  trim: number;
  target: number;
  auto: boolean;
  autoTrim?: number;
  manualDelay?: number;
};
export type Edit = {
  kind: "absolute" | "delta" | "reset" | "toggle";
  value: number;
};
export function edit(data: Timing, op: Edit) {
  const limit = (x: number) => Math.max(0, Math.min(180000, x));
  if (op.kind === "toggle") {
    if (data.auto) data.autoTrim = data.trim;
    else data.manualDelay = data.trim;
    data.auto = !data.auto;
    data.trim = data.auto
      ? (data.autoTrim ?? 0)
      : (data.manualDelay ?? data.target);
  }
  const base = data.auto ? data.base : 0;
  if (op.kind === "reset") data.trim = 0;
  if (op.kind === "absolute" || op.kind === "delta")
    data.trim = Math.round(
      limit(op.value + (op.kind === "delta" ? data.target : 0)) - base,
    );
  data.trim = Math.max(data.auto ? -180000 : 0, Math.min(180000, data.trim));
  data.target = limit(base + data.trim);
  return data;
}

// A trim relative to a former reference is not an absolute manual delay.
export function forgetBaseline(s: { auto: boolean; trim: number }) {
  Object.assign(s, {
    base: 0,
    signed: 0,
    history: [],
    autoTrim: undefined,
    manualDelay: undefined,
    trim: s.auto ? 0 : s.trim,
  });
}
