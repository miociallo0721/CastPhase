type Text = (s: string) => string;
type Source = { site: string; id: number; instance: string; title?: string };
type MixValue = {
  site: string;
  ref?: boolean;
  volume?: number;
  pan?: number;
  slot?: number;
};
type Mix = {
  values: MixValue[];
  route?: string;
  masterVolume?: number;
  mode?: string;
  control?: boolean;
};
type Session = { sources: Source[]; ref: number };
function read(): Record<string, Mix> {
  const data = JSON.parse(localStorage.mix || "{}");
  if (Array.isArray(data)) return { legacy: { values: data } };
  return data.version === 2 ? data.mixes : data;
}
const key = (d: Session) =>
  JSON.stringify(
    d.sources.map((s) => JSON.stringify([s.site, s.id === d.ref])).sort(),
  );
const remembered = new Map<string, string[]>();
function candidates(d: Session, p: MixValue) {
  return d.sources.filter(
    (s) =>
      s.site &&
      s.site === p.site &&
      (p.ref == null || p.ref === (s.id === d.ref)),
  );
}
function choices(d: Session) {
  const entries = read(),
    preferred = entries[key(d)];
  return [...new Set([preferred, ...Object.values(entries)])].filter((m) =>
    m?.values.some((p) => d.sources.some((s) => s.site && s.site === p.site)),
  );
}
function mapped(d: Session, m: Mix, ids: string[]) {
  const values = m.values.flatMap((p, i) =>
    ids[i] ? [{ ...p, instance: ids[i] }] : [],
  );
  if (
    !values.length ||
    new Set(values.map((p) => p.instance)).size !== values.length
  )
    return;
  const complete =
    values.length === m.values.length && values.length === d.sources.length;
  return {
    ...(complete ? m : {}),
    values,
    ref: d.ref,
    version: 2,
    instances: d.sources.map((s) => s.instance),
  };
}
export function findMix(d: Session) {
  for (const m of choices(d)) {
    if (m.values.length !== d.sources.length) continue;
    const matches = m.values.map((p) => candidates(d, p));
    if (matches.some((x) => x.length !== 1)) continue;
    const ids = matches.map((x) => x[0].instance);
    // Roles alone cannot identify two streams on the same site after a swap.
    if (
      new Set(m.values.map((p) => p.site)).size !== m.values.length &&
      JSON.stringify(remembered.get(key(d))) !== JSON.stringify(ids)
    )
      continue;
    const result = mapped(d, m, ids);
    if (result) return result;
  }
}
export function recall(d: Session, t: Text, apply: (m: object) => void) {
  const safe = findMix(d);
  if (safe) {
    apply(safe);
    return true;
  }
  const mixes = choices(d);
  if (!mixes.length) return false;
  const dialog = document.createElement("dialog"),
    title = document.createElement("h3"),
    picker = document.createElement("select"),
    rows = document.createElement("div"),
    ok = document.createElement("button"),
    cancel = document.createElement("button");
  title.textContent = t(
    "Assign saved tracks|分配已保存的音轨|保存トラックを割り当て",
  );
  picker.setAttribute("aria-label", title.textContent);
  dialog.setAttribute("aria-label", title.textContent);
  mixes.forEach((m, i) =>
    picker.add(
      new Option(
        i + 1 + " · " + m.values.map((p) => p.site).join(" / "),
        String(i),
      ),
    ),
  );
  ok.textContent = t("Apply|应用|適用");
  cancel.textContent = t("Cancel|取消|キャンセル");
  function fill() {
    rows.replaceChildren();
    const m = mixes[picker.selectedIndex];
    const inputs = m.values.map((p, i) => {
      const label = document.createElement("label"),
        select = document.createElement("select");
      label.textContent =
        i +
        1 +
        " · " +
        p.site +
        " · " +
        (p.ref ? t("Picture|画面|映像") : t("Audio|音轨|音声")) +
        " · " +
        Math.round((p.volume ?? 1) * 100) +
        "% · Pan " +
        (p.pan ?? 0) +
        " ";
      select.add(new Option(t("Skip|跳过|スキップ"), ""));
      for (const s of d.sources)
        if (s.site === p.site)
          select.add(
            new Option(
              (s.id === d.ref ? t("Picture|画面|映像") : t("Audio|音轨|音声")) +
                " · " +
                (s.title || s.site) +
                " #" +
                s.id,
              s.instance,
            ),
          );
      label.append(select);
      rows.append(label, document.createElement("br"));
      return select;
    });
    const selection = () =>
      mapped(
        d,
        m,
        inputs.map((x) => x.value),
      );
    rows.onchange = () => {
      ok.disabled = !selection();
    };
    ok.disabled = true;
    ok.onclick = () => {
      const result = selection();
      if (result) {
        apply(result);
        dialog.close();
      }
    };
  }
  picker.onchange = fill;
  cancel.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.append(title, picker, rows, ok, cancel);
  document.body.append(dialog);
  fill();
  dialog.showModal();
  return true;
}
export function saveMix(d: any) {
  if (!d.sources.length || !d.sources.every((s: Source) => s.site))
    return false;
  const values = d.sources.map((s: any) => ({
    ...Object.fromEntries(
      [
        "site",
        "volume",
        "pan",
        "auto",
        "trim",
        "mono",
        "solo",
        "mute",
        "voice",
        "bed",
        "crop",
        "normalize",
      ].map((k) => [k, s[k]]),
    ),
    ref: s.id === d.ref,
  }));
  const mixes = read();
  remembered.set(
    key(d),
    d.sources.map((s: Source) => s.instance),
  );
  mixes[key(d)] = {
    values,
    route: d.route,
    masterVolume: d.masterVolume,
    mode: d.mode,
    control: d.policy === "auto",
  };
  localStorage.mix = JSON.stringify({ version: 2, mixes });
  return true;
}
export function devices(t: Text, footer: Element) {
  const box = document.createElement("details");
  box.id = "sourcesMenu";
  box.innerHTML =
    "<summary>" +
    t("Playing tabs|正在播放的标签页|再生中のタブ") +
    "</summary><p>" +
    t(
      "Switch tabs, then open CastPhase there to connect.|切换到目标标签页后，打开扩展授权连接。|移動先で拡張を開いて接続します。",
    ) +
    '</p><div></div><button type="button"></button>';
  footer.before(box);
  const button = box.querySelector("button")!,
    list = box.querySelector("div")!;
  const ask = (cmd: string, id?: number) =>
    chrome.runtime.sendMessage({ to: "host", cmd, id });
  let state: any = { sources: [] },
    timer = 0,
    previous = "";
  async function update() {
    const granted = await chrome.permissions.contains({
      permissions: ["tabs"],
    });
    button.textContent = t(
      granted
        ? "Hide titles & revoke access|隐藏标题并撤销权限|権限を解除"
        : "Show titles & icons · optional access|授权显示标题与图标（可选）|タイトル表示を許可",
    );
    button.onclick = async () => {
      if (granted) await chrome.permissions.remove({ permissions: ["tabs"] });
      else await chrome.permissions.request({ permissions: ["tabs"] });
      void update();
    };
    const tabs = await ask("list");
    if (!box.open || !Array.isArray(tabs)) return;
    const hash = JSON.stringify([
      tabs,
      state.ref,
      state.sources.map((s: Source) => s.id),
    ]);
    if (hash === previous) return;
    previous = hash;
    list.replaceChildren();
    if (!tabs.length)
      list.textContent = t("No audible tabs|暂时没有发声的标签页|音声なし");
    for (const tab of tabs) {
      const row = document.createElement("button");
      if (tab.url) {
        const icon = document.createElement("img");
        icon.src =
          chrome.runtime.getURL("_favicon/") +
          "?pageUrl=" +
          encodeURIComponent(tab.url) +
          "&size=16";
        icon.alt = "";
        row.append(icon);
      }
      const name = document.createElement("span");
      name.textContent = tab.title || t("Tab |标签页 |タブ ") + tab.id;
      row.append(name);
      const role = document.createElement("small");
      role.textContent = t(
        tab.id === state.ref
          ? "Picture|画面|映像"
          : state.sources.some((s: Source) => s.id === tab.id)
            ? "Commentary|解说|解説"
            : tab.muted
              ? "Muted|静音|消音"
              : "Playing|播放中|再生中",
      );
      row.append(role);
      row.onclick = async () => {
        const result = await ask("visit", tab.id);
        if (result?.error) void update();
      };
      list.append(row);
    }
  }
  box.ontoggle = () => {
    clearInterval(timer);
    if (box.open) {
      void update();
      timer = window.setInterval(update, 2000);
    } else {
      list.replaceChildren();
      previous = "";
    }
  };
  return (d: any) => {
    state = d;
  };
}
