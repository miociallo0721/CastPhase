// Resolve the entire palette at build time to sRGB for CSS, SVG previews and canvas.
import { oklch, formatHex, wcagContrast } from "culori";
const palettes = {
  signature: {
    dark: "151319 211D26 3A3342 F2EDF4 B0A4B6 F0B8C6 96ABD9",
    light: "F8F4F7 FFFEFF E4DCE7 342B39 75687D A44970 506BA6",
  },
  studio: {
    dark: "171817 242623 3B3E39 F1F0E8 B2B5AA DFDFD4 A8B6A0",
    light: "F0F0EA FAFAF6 DDDED5 353830 6C7165 525D4E 627C75",
  },
  future: {
    dark: "11191D 1B272C 31434A EAF4F5 A0B6BF 83D7D4 A7BCD9",
    light: "F0F7F7 FCFFFF D0E3E3 263D43 57747B 217B80 536E9C",
  },
};
function shift(color, delta) {
  const c = oklch(color);
  return formatHex({ ...c, l: Math.min(1, Math.max(0, c.l + delta)) });
}
function tint(surface, ink, ratio) {
  const s = oklch(surface),
    i = oklch(ink);
  return formatHex({
    ...i,
    l: s.l + (i.l - s.l) * ratio,
    c: s.c * (1 - ratio) + i.c * ratio,
  });
}
function readable(color, surfaces, direction, min = 4.55) {
  for (let i = 0; i <= 100; i++) {
    const adjusted = shift(color, i * 0.005 * direction);
    if (surfaces.every((s) => wcagContrast(adjusted, s) >= min))
      return adjusted;
  }
  throw Error("Contrast unreachable for " + color);
}
export function tokens(collection, mode) {
  const dark = mode === "dark",
    dir = dark ? 1 : -1;
  const [background, surface, border, foreground, muted, accent, secondary] =
    palettes[collection][mode].split(" ").map((hex) => "#" + hex);
  const elevated = shift(surface, dir * 0.025),
    hover = shift(surface, dir * 0.05);
  const panels = [background, surface, elevated, hover];
  const onAccent = dark ? "#151319" : "#ffffff";
  const ink = (color) => readable(color, panels, dir);
  const t = {
    background,
    surface,
    "surface-elevated": elevated,
    "surface-hover": hover,
    "surface-active": shift(surface, dir * 0.08),
    border,
    "border-subtle": shift(border, -dir * 0.032),
    "border-strong": readable(border, panels, dir, 3.05),
    foreground,
    "foreground-secondary": shift(foreground, -dir * 0.09),
    "foreground-muted": ink(muted),
    "foreground-disabled": shift(muted, -dir * 0.12),
    accent: readable(accent, [onAccent], dir),
    "accent-hover": readable(shift(accent, dir * 0.035), [onAccent], dir),
    "accent-active": readable(shift(accent, -dir * 0.05), [onAccent], dir),
    "accent-subtle": tint(surface, accent, 0.1),
    "on-accent": onAccent,
    secondary,
    "secondary-subtle": tint(surface, secondary, 0.1),
    "focus-ring": ink(secondary),
    selection: tint(surface, secondary, 0.23),
    "waveform-reference": secondary,
    "waveform-commentary": accent,
    "waveform-master": tint(accent, secondary, 0.5),
    "chart-grid": border,
    "chart-axis": ink(muted),
    "chart-cursor": foreground,
    "meter-track": shift(surface, dir * 0.075),
  };
  t["accent-text"] = readable(
    accent,
    [...panels, t["accent-subtle"], t["surface-active"]],
    dir,
  );
  t["secondary-text"] = readable(
    secondary,
    [...panels, t["secondary-subtle"]],
    dir,
  );
  for (const [name, color] of Object.entries(
    dark
      ? {
          success: "#82D4AF",
          warning: "#FFBF78",
          error: "#EF8790",
          info: "#A8C6F4",
        }
      : {
          success: "#277553",
          warning: "#995100",
          error: "#B83B4B",
          info: "#3F6091",
        },
  )) {
    const subtle = tint(surface, color, 0.075);
    t[name + "-subtle"] = subtle;
    t[name] = readable(color, [surface, background, subtle], dir);
  }
  for (const [meter, state] of [
    ["normal", "success"],
    ["warning", "warning"],
    ["clip", "error"],
  ])
    t["meter-" + meter] = readable(t[state], [t["meter-track"]], dir, 3.05);
  for (let n = 1; n <= 5; n++) {
    const c = oklch(accent);
    t["aux-" + n] = readable(
      formatHex({ ...c, h: (c.h ?? 0) + n * 137.508, c: Math.max(0.065, c.c) }),
      [background, surface],
      dir,
    );
  }
  return t;
}
export function themeCSS() {
  let css = "";
  for (const collection of Object.keys(palettes))
    for (const mode of ["light", "dark"]) {
      const t = tokens(collection, mode);
      css += `:root[data-collection="${collection}"][data-mode="${mode}"]{color-scheme:${mode};${Object.entries(
        t,
      )
        .map(([k, v]) => "--" + k + ":" + v + ";")
        .join("")}}\n`;
      css += `[data-mode="${mode}"] [data-preview="${collection}"]{--sample-bg:${t.background};--sample-a:${t.accent};--sample-b:${t.secondary}}\n`;
    }
  return css;
}
