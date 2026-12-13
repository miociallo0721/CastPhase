type Text = (s: string) => string;
type Source = { site: string; id: number };
const key = (d: any) =>
  JSON.stringify(d.sources.map((s: Source) => [s.site, s.id === d.ref]));
export function findMix(d: any) {
  const old = JSON.parse(localStorage.mix || "{}");
  if (Array.isArray(old)) return { values: old };
  return old[key(d)];
}
export function saveMix(d: any) {
  if (!d.sources.every((s: Source) => s.site)) return false;
  const values = d.sources.map((s: any) => ({
    ...Object.fromEntries(
      [
        "site",
        "volume",
        "pan",
        "auto",
        "trim",
        "mono",
        "mute",
        "voice",
        "bed",
        "crop",
        "normalize",
      ].map((k) => [k, s[k]]),
    ),
    ref: s.id === d.ref,
  }));
  const old = JSON.parse(localStorage.mix || "{}");
  const mixes = Array.isArray(old) ? {} : old;
  mixes[key(d)] = {
    values,
    route: d.route,
    masterVolume: d.masterVolume,
    mode: d.mode,
    control: d.policy === "auto",
  };
  localStorage.mix = JSON.stringify(mixes);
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
