type Series = (number | null)[][];
const plots = new WeakMap<HTMLCanvasElement, Series>();
export function chart(canvas: HTMLCanvasElement, series: Series) {
  plots.set(canvas, series);
  const g = canvas.getContext("2d")!;
  const css = getComputedStyle(canvas);
  const color = (token: string) => css.getPropertyValue("--" + token).trim();
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const scale = devicePixelRatio;
  if (
    canvas.width !== Math.round(w * scale) ||
    canvas.height !== Math.round(h * scale)
  ) {
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
  }
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, w, h);
  g.setLineDash([]);
  g.lineWidth = 1;
  g.strokeStyle = color("chart-grid");
  g.beginPath();
  for (let step = 1; step < 8; step++) {
    const x = Math.floor((w * step) / 8) + 0.5;
    g.moveTo(x, 0);
    g.lineTo(x, h);
  }
  for (let i = 1; i < 4; i++) {
    const y = Math.floor((h * i) / 4) + 0.5;
    g.moveTo(0, y);
    g.lineTo(w, y);
  }
  g.stroke();
  g.fillStyle = color("chart-axis");
  for (let i = 1; i < 8; i++) g.fillRect(Math.floor((w * i) / 8), h - 4, 1, 4);
  series.forEach((values, j) => {
    const data = values.filter(
      (x): x is number => x !== null && Number.isFinite(x),
    );
    if (!data.length) return;
    const history = series.length > 1;
    const stroke =
      canvas.id === "fft"
        ? "waveform-master"
        : history
          ? j
            ? "waveform-reference"
            : "waveform-commentary"
          : "source";
    g.strokeStyle = color(stroke);
    g.lineWidth = 1.65;
    g.setLineDash(
      history ? (j ? [5, 4] : []) : color("pattern").split(" ").map(Number),
    );
    const low = Math.min(0, ...data),
      span = Math.max(0.001, Math.max(0, ...data) - low);
    let draw = false;
    g.beginPath();
    values.forEach((v, i) => {
      if (v == null) {
        draw = false;
        return;
      }
      const x = 4 + (i * (w - 8)) / (values.length - 1 || 1),
        y = h - 8 - ((v - low) / span) * (h - 16);
      if (draw) g.lineTo(x, y);
      else g.moveTo(x, y);
      if (history && i === values.length - 1) {
        g.fillStyle = color("chart-cursor");
        g.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
      draw = true;
    });
    g.stroke();
  });
}
function redraw() {
  for (const canvas of document.querySelectorAll("canvas")) {
    const values = plots.get(canvas);
    if (values) chart(canvas, values);
  }
}
window.addEventListener("palettechange", redraw);
window.addEventListener("resize", redraw);
