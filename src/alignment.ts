// Editor values are absolute seconds. The mixer accepts millisecond trim relative to Auto.
import { edit, type Edit, type Timing } from "./timing";
type Translate = (text: string) => string;
export function parseTime(text: string, current: number) {
  const match = /^([+-]?)(\d+(?:[.,]\d+)?|[.,]\d+)\s*(ms|s)?$/i.exec(
    text.trim(),
  );
  if (!match) return null;
  const n =
    Number(match[2].replace(",", ".")) *
    (match[3]?.toLowerCase() === "ms" ? 1 : 1000);
  const value = match[1] ? current + (match[1] === "-" ? -n : n) : n;
  return value < 0 || value > 180000 ? null : Math.round(value);
}
export function mountAlignment(
  card: HTMLElement,
  t: Translate,
  commit: (op: Edit) => Promise<void>,
) {
  const root = card.querySelector<HTMLElement>(".align")!;
  const name = t("Delay in seconds|延迟秒数|遅延秒数");
  root.innerHTML = `<div class="adjust"><button data-step="-100" aria-label="-100 ms">−</button><label><input data-key="trim" type="text" aria-label="${name}" autocomplete="off" spellcheck="false"> s</label><button data-step="100" aria-label="+100 ms">+</button></div>
 <div class="ruler" role="slider" tabindex="0" aria-label="${name}" aria-valuemin="0" aria-valuemax="180" aria-keyshortcuts="ArrowLeft ArrowRight Home"><i></i></div>
 <div class="scale"><small>${t("Earlier|提前解说|早める")}</small><button data-step="reset"></button><small>${t("Later|延迟解说|遅らせる")}</small></div>`;
  const field = root.querySelector("input")!,
    ruler = root.querySelector<HTMLElement>(".ruler")!,
    reset = root.querySelector<HTMLButtonElement>("button[data-step=reset]")!;
  let data: Timing,
    preview: number | undefined,
    start = 0,
    origin = 0;
  const base = () => (data.auto ? data.base : 0);
  const limit = (ms: number) => Math.max(0, Math.min(180000, ms));
  function paint(ms: number) {
    const seconds = (ms / 1000).toFixed(3);
    if (document.activeElement !== field) field.value = seconds;
    ruler.setAttribute("aria-valuenow", seconds);
    ruler.setAttribute("aria-valuetext", seconds + " s");
    const delta = Math.round(ms - base());
    ruler.style.setProperty("--shift", ((-delta * 0.4) % 40) + "px");
    reset.textContent =
      (data.auto ? t("Trim|微调|微調整") : t("Delay|延迟|遅延")) +
      " " +
      (delta > 0 ? "+" : "") +
      delta +
      " ms";
    reset.title = t("Reset adjustment|重置调整|調整をリセット");
    reset.setAttribute("aria-label", reset.title + " · " + reset.textContent);
    root.querySelector<HTMLButtonElement>('[data-step="-100"]')!.disabled =
      ms <= 0;
    root.querySelector<HTMLButtonElement>('[data-step="100"]')!.disabled =
      ms >= 180000;
  }
  let pending = 0;
  let latest: Timing;
  function apply(op: Edit) {
    preview = undefined;
    edit(data, op);
    paint(data.target);
    pending++;
    void commit(op).finally(() => {
      if (!--pending) {
        data = { ...latest };
        if (preview === undefined) paint(data.target);
      }
    });
  }
  const home: Edit = { kind: "reset", value: 0 };
  const stepBy = (value: number) => apply({ kind: "delta", value });
  root.onclick = (e) => {
    e.stopPropagation();
    const step = (e.target as HTMLElement).dataset.step;
    if (step === "reset") apply(home);
    else if (step) stepBy(Number(step));
  };
  field.onfocus = () => field.select();
  field.onkeydown = (e) => {
    if (e.key === "Escape") {
      field.value = (data.target / 1000).toFixed(3);
      field.setCustomValidity("");
      field.blur();
    }
    if (e.key === "Enter") {
      e.preventDefault();
      if (field.reportValidity()) field.blur();
    }
  };
  field.oninput = () =>
    field.setCustomValidity(
      parseTime(field.value, data.target) === null
        ? t("Enter 0–180 s|请输入 0–180 秒|0–180 秒で入力")
        : "",
    );
  field.onchange = (e) => {
    e.stopPropagation();
    const value = parseTime(field.value, data.target);
    field.setCustomValidity("");
    if (value !== null) {
      if (/^[+-]/.test(field.value.trim())) stepBy(value - data.target);
      else apply({ kind: "absolute", value });
    }
    field.value = ((value ?? data.target) / 1000).toFixed(3);
  };
  ruler.onkeydown = (e) => {
    if (!["ArrowLeft", "ArrowRight", "Home"].includes(e.key)) return;
    e.preventDefault();
    if (e.key === "Home") apply(home);
    else stepBy((e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 10));
  };
  ruler.onpointerdown = (e) => {
    if (e.button !== 0) return;
    ruler.setPointerCapture(e.pointerId);
    start = e.clientX;
    origin = data.target;
    preview = origin;
  };
  ruler.onpointermove = (e) => {
    if (!ruler.hasPointerCapture(e.pointerId)) return;
    preview = limit(
      origin + Math.round((e.clientX - start) / 4) * (e.shiftKey ? 1 : 10),
    );
    paint(preview);
  };
  ruler.onpointerup = () => {
    if (preview !== undefined && preview !== origin) stepBy(preview - origin);
    preview = undefined;
  };
  ruler.onpointercancel = () => {
    preview = undefined;
    paint(data.target);
  };
  ruler.ondblclick = () => apply(home);
  return (timing: Timing) => {
    latest = timing;
    if (pending) return;
    data = { ...timing };
    if (preview === undefined) paint(data.target);
  };
}
