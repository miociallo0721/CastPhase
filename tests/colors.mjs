import { tokens } from "../design/tokens.mjs";
import { wcagContrast } from "culori";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const rows = [];
const checks = [
  [
    4.5,
    ["foreground", "foreground-muted", "foreground-secondary"],
    ["surface", "surface-elevated", "surface-hover", "background"],
  ],
  [4.5, ["foreground"], ["surface-active", "selection"]],
  [4.5, ["on-accent"], ["accent", "accent-active", "accent-hover"]],
  [4.5, ["secondary-text"], ["secondary-subtle", "surface"]],
  [4.5, ["accent-text"], ["accent-subtle", "surface", "background"]],
  [4.5, ["error"], ["surface-hover", "surface-elevated"]],
  ...["info", "success", "warning", "error"].map((s) => [
    4.5,
    [s],
    [s + "-subtle", "surface", "background"],
  ]),
  [
    3,
    ["border-strong", "focus-ring"],
    ["background", "surface", "surface-elevated", "surface-hover"],
  ],
  [
    3,
    [
      "waveform-reference",
      "waveform-commentary",
      "waveform-master",
      "chart-axis",
      "chart-cursor",
    ],
    ["background", "surface"],
  ],
  [3, ["meter-normal", "meter-warning", "meter-clip"], ["meter-track"]],
  [
    4.5,
    Array.from({ length: 5 }, (_, i) => "aux-" + (i + 1)),
    ["background", "surface"],
  ],
];
for (const name of ["signature", "studio", "future"])
  for (const mode of ["dark", "light"]) {
    const t = tokens(name, mode);
    for (const [min, inks, surfaces] of checks)
      for (const ink of inks)
        for (const surface of surfaces) {
          const ratio = wcagContrast(t[ink], t[surface]);
          rows.push({ name, mode, ink, surface, min, ratio });
        }
  }
const failures = rows.filter((r) => r.ratio < r.min);
console.log(rows.length, "checks", failures);
assert.equal(failures.length, 0);
mkdirSync("artifacts/results", { recursive: true });
writeFileSync(
  "artifacts/results/contrast.csv",
  [
    "collection,mode,token,background,minimum,ratio",
    ...rows.map((r) =>
      [r.name, r.mode, r.ink, r.surface, r.min, r.ratio.toFixed(3)].join(","),
    ),
  ].join("\n") + "\n",
);
