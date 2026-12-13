// All watermarks use 20 ms AudioContext frames, including visual ticks.
export type Stamp = { generation: number; request: number; epoch: number };
export type Evidence = Stamp & {
  watermarks: number[];
  activity: number[];
  stable?: boolean;
  ms?: number;
  conflict?: boolean;
  audio?: { valid: boolean };
};
export function current(d: Stamp, active: Stamp, age: number) {
  return (
    d.generation === active.generation &&
    d.request === active.request &&
    d.epoch === active.epoch &&
    age >= 0 &&
    age <= 3000
  );
}
export function verify(
  d: Evidence,
  check: Stamp & { start: number; floor: number },
  now: number,
  clock: number,
) {
  const span = d.audio?.valid ? 3000 : 5000;
  return (
    d.epoch === check.epoch &&
    d.generation === check.generation &&
    d.request > check.request &&
    now - check.start >= span &&
    now - check.start <= 12000 &&
    d.stable &&
    !d.conflict &&
    Number.isFinite(d.ms) &&
    d.watermarks.length === 2 &&
    d.watermarks.every(
      (t, i) =>
        t >= check.floor + span / 20 &&
        clock - t <= 150 &&
        d.activity[i] > check.floor,
    )
  );
}
export const interval = (cost: number) =>
  Math.min(2600, Math.max(850, cost * 2));

// Split jobs still expire after three seconds. Adjust only the spacing
// between independent votes, bounded by one round of the active sources.
export function cadence(cost: number, count: number, split: boolean) {
  if (!split || count < 2) return { period: interval(cost), gap: 5000 };
  const period = Math.min(interval(cost), 2600 / count);
  const gap = Math.min(
    10500,
    Math.max(5000, Math.ceil((Math.max(cost, period) + 250) * count)),
  );
  return { period, gap };
}
