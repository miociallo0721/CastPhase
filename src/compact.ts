import { labels as healthLabels, type Health } from "./health";
type Translate = (s: string) => string;
type Send = (cmd: string, extra?: object) => Promise<void>;
const el = (id: string) => document.getElementById(id)!;
function icon(path: string) {
  return (
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    path +
    '"/></svg>'
  );
}
const settings = icon(
  "M4 7h9m4 0h3M4 17h3m4 0h9M17 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
);
const screen = icon(
  "M5 4h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M8 21h8M12 17v4",
);
const phones = icon(
  "M3 17v-5a9 9 0 0 1 18 0v5M3 13h4v7H5q-2 0-2-2zM21 13h-4v7h2q2 0 2-2z",
);
const swap = icon("M4 9l4-4 4 4M8 5v14M12 15l4 4 4-4M16 19V5");
const refresh = icon("M20 10a8.2 8.2 0 1 0-1 7M20 5v5h-5");
const speaker = icon("M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12");
export function compact(t: Translate, call: Send) {
  const header = document.querySelector("header")!,
    add = document.querySelector("[data-key=add]")!.parentElement!;
  const language = el("language");
  header.insertAdjacentHTML(
    "beforeend",
    `<button id="prefsButton" aria-expanded="false" aria-controls="prefs" aria-label="${t("Settings|设置|設定")}">${settings}</button>`,
  );
  header.insertAdjacentHTML(
    "afterend",
    '<section hidden id="prefs"><div class="row"></div></section>',
  );
  el("prefs").firstElementChild!.append(t("Language|语言|言語"), language);
  el("prefs").append(document.querySelector("footer")!);
  const main = document.querySelector("main")!;
  add.id = "connect";
  header.insertAdjacentHTML(
    "afterend",
    `<div id="subhead" hidden><button id="back" aria-label="${t("Back|返回|戻る")}">${icon("M15 5l-7 7 7 7")}</button><strong></strong></div>`,
  );
  add.insertAdjacentHTML(
    "afterend",
    `<details id="optional"><summary>${t("Picture options|画面选项|映像オプション")}</summary><label><input type="checkbox" id="control">${t("Allow rewind, pause and 0.95–1.05× this session|本次允许回退、暂停和 0.95–1.05 倍速|今回は巻き戻し・一時停止・0.95〜1.05倍速を許可")}</label><label><input type="checkbox" id="hd">${t("Capture for delayed viewing|捕获画面供延迟窗口使用|遅延表示用に映像を取得")}</label><label id="qualityLabel" hidden>${t("Capture limit|捕获上限|取得上限")} <select id="quality"><option value="source">${t("Source|原画面|元映像")} · 4K 60</option><option value="hd">1080p 60</option><option value="economy">720p 30</option></select></label></details>
 <div id="quick" hidden>
 <div class="row"><strong id="health" role="status"></strong><i></i><button id="expand" aria-controls="syncDetails" aria-expanded="false">${t("Sync details|同步详情|同期の詳細")}${icon("M9 6l6 6-6 6")}</button></div>
 <section id="pair"></section>
 <div id="routes">${["Commentary|仅解说|解説", "Mix|混合|ミックス", "Original|原声|原音"].map((s, i) => '<button data-route="' + ["replace", "mix", "monitor"][i] + '">' + t(s) + "</button>").join("")}</div>
 <label id="level">${speaker}<input type="range" id="master" min="0" max="100" aria-label="${t("Output volume|输出音量|出力音量")}"><span id="percent"></span></label>
 <div id="actions"><button data-key="reset">${refresh}${t("Resync|重新同步|再同期")}</button><button class="danger" data-key="stop">${icon("M6 6h12v12H6z")}${t("Stop|停止|停止")}</button></div></div>
 <div id="syncDetails" hidden></div>`,
  );

  const hd = el("hd") as HTMLInputElement;
  hd.oninput = () => (el("qualityLabel").hidden = !hd.checked);
  (el("quality") as HTMLSelectElement).value = localStorage.quality || "source";
  const details = el("syncDetails");
  const choose = document.createElement("select");
  choose.setAttribute("aria-label", t("Commentary|解说|解説"));
  choose.onchange = (e) => {
    e.stopPropagation();
    selected = Number(choose.value);
    paint();
  };
  details.append(choose, el("controls"), el("tracks"));
  const pair = el("pair");
  const titles = {
    home: "",
    sync: t("Sync details|同步详情|同期の詳細"),
    source: t("Source|来源管理|入力管理"),
    prefs: t("Settings|设置|設定"),
  };
  type Page = keyof typeof titles;
  let page: Page = "home",
    selected = 0,
    anchor: HTMLElement | null = null,
    scroll = 0;
  let model: any,
    key = "",
    active: number | undefined;
  void chrome.tabs
    .query({ active: true, lastFocusedWindow: true })
    .then(([tab]) => {
      active = tab?.id;
      if (model) paint();
    });
  function paint() {
    const { sources, ref } = model;
    const paired = sources.length > 1;
    const home = page === "home";
    main.dataset.page = page;
    header.hidden = !home;
    el("subhead").hidden = home;
    el("subhead").querySelector("strong")!.textContent = titles[page];
    el("prefs").hidden = page !== "prefs";
    el("prefsButton").setAttribute("aria-expanded", String(page === "prefs"));
    el("expand").setAttribute("aria-expanded", String(page === "sync"));
    el("guide").hidden = !home || paired;
    add.hidden = !home || sources.some((x: any) => x.id === active);
    el("optional").hidden = !home || !!ref;
    el("quick").hidden = !home || !ref;
    el("sourcesMenu").hidden = !home;
    if (!home) (el("sourcesMenu") as HTMLDetailsElement).open = false;
    for (const child of el("quick").children)
      if (child !== pair) (child as HTMLElement).hidden = !paired;
    details.hidden = page !== "sync" && page !== "source";
    el("controls").hidden = page !== "sync";
    choose.hidden = page !== "sync" || sources.length < 3;
    for (const card of details.querySelectorAll("article"))
      card.hidden = Number(card.dataset.id) !== selected;
  }
  function open(next: Page, id = 0) {
    if (!model) return;
    if (page === "home") {
      anchor = document.activeElement as HTMLElement;
      scroll = window.scrollY;
    }
    page = next;
    selected = id;
    choose.value = String(id);
    paint();
    if (page === "home") {
      details.querySelectorAll("details").forEach((x) => (x.open = false));
      const target =
        anchor?.isConnected && anchor.getClientRects().length
          ? anchor
          : el("prefsButton");
      target.focus({ preventScroll: true });
      window.scrollTo(0, scroll);
    } else {
      window.scrollTo(0, 0);
      el("back").focus({ preventScroll: true });
    }
  }
  el("back").onclick = () => open("home");
  el("prefsButton").onclick = () => open("prefs");
  el("expand").onclick = () =>
    open("sync", model.sources.find((s: any) => s.id !== model.ref).id);
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      page !== "home" &&
      !e.defaultPrevented &&
      !(e.target instanceof HTMLInputElement)
    ) {
      e.preventDefault();
      open("home");
    }
  });
  function updatePair(d: any, aux: any[]) {
    model = d;
    const identity = d.ref + ":" + d.sources.map((s: any) => s.instance).join();
    if (key !== identity) {
      key = identity;
      pair.replaceChildren();
      choose.replaceChildren();
      if (page !== "home" && anchor?.dataset.id) anchor = null;
      const ref = d.sources.find((s: any) => s.id === d.ref);
      if (ref)
        for (const [i, s] of [ref, ...aux].entries()) {
          const row = document.createElement("button");
          row.className = "sourceRow";
          row.dataset.id = s.id;
          const role = i
            ? t("Commentary|解说|解説") + (aux.length > 1 ? " " + i : "")
            : t("Picture|画面|映像");
          row.innerHTML =
            (i ? phones : screen) +
            "<span><small>" +
            role +
            "</small><b></b></span>" +
            icon("M9 6l6 6-6 6");
          row.onclick = () => open("source", s.id);
          pair.append(row);
          if (i) choose.add(new Option("", String(s.id)));
        }
      if (aux.length === 1) {
        const button = document.createElement("button");
        button.id = "swap";
        button.innerHTML = swap;
        button.setAttribute("aria-label", t("Swap sources|交换来源|入れ替え"));
        button.onclick = () => void call("ref", { id: aux[0].id });
        pair.append(button);
      }
      if (
        (page === "sync" && !aux.some((x) => x.id === selected)) ||
        (page === "source" && !d.sources.some((x: any) => x.id === selected))
      )
        open("home");
    }
    if (page === "sync" && choose.value !== String(selected))
      choose.value = String(selected);
    for (const s of d.sources) {
      const title = s.title || s.site;
      const label = pair.querySelector('[data-id="' + s.id + '"] b')!;
      if (label.textContent !== title) label.textContent = title;
      const choice = choose.querySelector('option[value="' + s.id + '"]');
      if (choice && choice.textContent !== title) choice.textContent = title;
    }
    paint();
  }
  const slider = el("master") as HTMLInputElement;
  slider.oninput = () => {
    el("percent").textContent = slider.value + "%";
    void call("master", { value: slider.valueAsNumber / 100 });
  };
  const routes = el("routes").querySelectorAll("button");
  routes.forEach(
    (b) => (b.onclick = () => void call("route", { value: b.dataset.route })),
  );
  return (d: any) => {
    const aux = d.sources.filter((s: any) => s.id !== d.ref);
    updatePair(d, aux);
    if (d.ref) {
      el("qualityLabel").hidden = true;
      for (const id of ["control", "hd"])
        (el(id) as HTMLInputElement).checked = false;
    }
    if (!aux.length) return;
    const [tone, label] = healthLabels[d.sessionHealth as Health];
    el("health").dataset.tone = tone;
    const msg =
      d.sessionHealth === "attention" &&
      !d.viewer &&
      aux.some((s: any) => s.confirmed && s.auto && s.ms < -80)
        ? t("Choose how to delay video|请选择画面延迟方式|映像の調整方法を選択")
        : tone === "success"
          ? "✓  " + t("In sync|已同步|同期済み")
          : t(label);
    if (el("health").textContent !== msg) el("health").textContent = msg;
    routes.forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.route === d.route)),
    );
    if (document.activeElement !== slider)
      slider.value = String(Math.round(100 * d.masterVolume));
    el("percent").textContent = slider.value + "%";
  };
}
const phases: Record<string, string> = {
  timeout: "Player timed out|播放器响应超时|応答なし",
  checking: "Checking player|检查播放器|確認中",
  ready: "Player available|可控制播放器|操作可能",
  pause: "Picture paused|画面已暂停|一時停止中",
  slow: "Slowing picture|画面减速中|減速中",
  seek: "Rewinding|正在回退|巻き戻し中",
  verify: "Checking playback|检查播放进度|再生を確認中",
  done: "Remeasuring|重新匹配中|再照合中",
  caught: "Player returned to live|播放器追回了直播|ライブに復帰",
  interrupted: "Playback changed|播放已被打断|再生が変化しました",
  missing: "No active player found|未找到可控的播放器|再生対象なし",
  ambiguous: "Multiple players|检测到多个播放器|複数のプレーヤー",
  permission:
    "Reopen on the picture tab|请在画面页重新打开扩展|映像タブで開き直してください",
  noDvr: "Outside rewind range|超出回看范围|範囲外",
  noRate: "Slowdown unavailable|无法减速|減速不可",
  resume: "Resume playback manually|请手动继续播放|手動で再生",
  busy: "Player busy|播放器忙|処理中",
  lost: "Player disconnected|播放器已断开|切断",
  unavailable: "Player unavailable|无法控制播放器|操作不可",
};
export function recovery(t: Translate, call: Send) {
  el("guide").insertAdjacentHTML(
    "afterend",
    `<section hidden id="recovery"><strong role="status"></strong><aside></aside><div class="row"></div></section>`,
  );
  const box = el("recovery");
  const mainRow = box.querySelector(".row")!;
  const more = document.createElement("details");
  more.className = "methods";
  more.innerHTML =
    "<summary>" +
    t("More options|其他方式|その他の方法") +
    "</summary><div class='row'></div>";
  if (!document.body.classList.contains("wide")) box.append(more);
  const target = document.createElement("select");
  target.setAttribute("aria-label", t("Align picture to|画面对齐到|同期対象"));
  target.onchange = (e) => {
    e.stopPropagation();
    if (latest) render(latest);
  };
  mainRow.before(target);
  let latest: any;
  const labels: Record<string, string> = {
    auto: "Adjust player|调整原播放器|プレーヤーを調整",
    probe: "Check player|检测播放器|確認",
    pause: "Pause & resume|暂停后续播|一時停止・再開",
    slow: "Slow down|减速|減速",
    viewer: "Buffer video|缓存画面|映像をバッファ",
    endViewer: "Stop window|停止延迟窗口|表示終了",
    control: "Auto this session|本次自动调整|今回は自動",
    cancel: "Stop adjustment|停止调整|調整を停止",
  };
  const buttons = Object.keys(labels).map((k) => {
    const button = document.createElement("button");
    button.dataset.action = k;
    button.textContent = t(labels[k]);
    if (k === "auto") button.className = "primary";
    const extra =
      more.isConnected && ["pause", "slow", "probe", "control"].includes(k);
    (extra ? more.lastElementChild! : mainRow).append(button);
    return button;
  });
  return render;
  function render(d: any) {
    latest = d;
    const ref = d.sources.find((s: any) => s.id === d.ref);
    const aux = d.sources.filter((s: any) => s.id !== d.ref);
    const candidates = aux.filter(
      (s: any) => s.confirmed && s.ms < -80 && s.auto && !s.conflict,
    );
    const multiple = aux.length > 1;
    const ids = candidates.map((s: any) => s.instance).join();
    if (target.dataset.ids !== ids) {
      target.dataset.ids = ids;
      target.replaceChildren(
        new Option(t("Choose commentary|选择要对齐的解说|解説を選択"), ""),
      );
      for (const s of candidates)
        target.add(new Option(s.title || s.site, String(s.id)));
    }
    const late = multiple
      ? candidates.find((x: any) => x.id === Number(target.value))
      : candidates[0];
    const c = d.correction ?? { phase: "idle" },
      v = d.viewer;
    const busy = ["checking", "pause", "slow", "seek", "verify"].includes(
      c.phase,
    );
    const enabled = d.policy === "auto";
    box.hidden =
      !ref ||
      !(
        candidates.length ||
        busy ||
        c.result === "verifying" ||
        c.result === "partial" ||
        c.result === "inconclusive" ||
        c.result === "insufficient" ||
        enabled ||
        v ||
        d.videoError ||
        !["idle", "done", "ready"].includes(c.phase)
      );
    if (box.hidden) return;
    target.hidden =
      !multiple ||
      !candidates.length ||
      busy ||
      !!v ||
      c.result === "verifying";
    const show = new Set<string>();
    if (v) show.add("endViewer");
    else if (enabled || busy || c.phase !== "idle") show.add("cancel");
    else if (d.videoError) show.add("endViewer");
    if (late && !busy && !v && c.result !== "verifying") {
      show.add("auto");
      show.add("pause");
      show.add("probe");
      if (late.ms >= -1000) show.add("slow");
      if (!enabled && aux.length === 1) show.add("control");
      if (!ref.hd || ref.signal === "visible") show.add("viewer");
    }
    more.hidden = !show.has("pause");
    if (more.hidden) more.open = false;
    for (const button of buttons) {
      const k = button.dataset.action!;
      button.hidden = !show.has(k);
      if (k === "cancel" || k === "endViewer")
        button.textContent = t(
          (k === "cancel" ? busy || enabled : v)
            ? labels[k]
            : "Dismiss|关闭提示|閉じる",
        );
      button.onclick = () =>
        void call(k === "cancel" ? "control" : k, {
          id: late?.id,
          value: k === "control",
        });
    }
    const tone = healthLabels[d.sessionHealth as Health]?.[0] ?? "neutral";
    box.querySelector("strong")!.dataset.tone = tone;
    const remaining = Math.ceil((c.until - Date.now()) / 1000);
    box.querySelector("strong")!.textContent = v
      ? v.selecting
        ? t(
            "Select the picture tab in the new window|请在新窗口选择画面标签页|新しいウィンドウで映像タブを選択",
          )
        : (v.playing
            ? t("Delayed window|延迟窗口|遅延表示")
            : t("Video ready in|画面缓存剩余|映像準備まで")) +
          " · " +
          ((v.playing ? v.measured : v.delay - v.queued) / 1000).toFixed(2) +
          " s"
      : busy
        ? (c.recovery
            ? t("Recovering seek delay|补偿回退耗时|シーク遅延を補正中")
            : t(phases[c.phase])) +
          (remaining > 0 ? " · " + remaining + " s" : "")
        : late
          ? t("Picture ahead|画面超前|映像が先行") +
            " " +
            (-late.ms / 1000).toFixed(2) +
            " s" +
            (aux.length > 1 ? " · " + late.title : "")
          : enabled
            ? t("Auto picture control on|画面自动调整已开启|映像の自動調整オン")
            : t("Picture control|画面控制|映像の調整");
    box.querySelector("aside")!.textContent = [
      !target.hidden
        ? t(
            "Moving the picture affects all tracks.|调整画面将影响所有音轨。|映像の調整は全入力に影響します。",
          )
        : v?.playing && d.sessionHealth === "holding"
          ? t(
              "Playback continues. Waiting for shared sound or motion.|画面继续播放，等待共同背景声或画面变化。|再生中。共通の音声や動きを待っています。",
            )
          : v?.playing && d.sessionHealth === "locked"
            ? t(
                "In sync in the delayed window|延迟窗口已同步|遅延ウィンドウで同期済み",
              )
            : late && !busy && !v
              ? t(
                  "Adjust the original player or watch buffered video in a separate window.|优先调整原播放器。无法回退时，可在独立窗口缓存并观看画面。|元のプレーヤーを調整するか、別ウィンドウで遅延映像を視聴できます。",
                )
              : "",
      c.result === "partial"
        ? t(
            "Extra rewind compensated with audio|已用音频延迟补偿额外回退|音声遅延で補正済み",
          )
        : c.result === "inconclusive"
          ? t("Insufficient evidence|证据不足|証拠不足")
          : c.result === "insufficient"
            ? t("More delay needed|回退不足|巻き戻し不足")
            : c.result === "aligned"
              ? ""
              : !busy && phases[c.phase]
                ? t(phases[c.phase])
                : "",
      c.measurement === "over" && c.result === "verifying"
        ? t("Extra rewind|额外回退|超過") + " " + c.errorMs + " ms"
        : "",
      c.rewind != null ? "DVR " + c.rewind.toFixed(1) + " s" : "",
      c.encrypted ? "EME" : "",
      d.videoError === "source"
        ? t(
            "Picture not verified. Share the original picture tab or reconnect with picture capture.|无法核验画面。请共享原画面标签页，或重连时开启画面捕获。|元の映像タブを共有するか、映像取得を有効にして再接続してください。",
          )
        : d.videoError === "cancelled"
          ? t(
              "Sharing cancelled or denied|已取消或未授权共享|共有がキャンセルまたは拒否されました",
            )
          : d.videoError === "tab-only"
            ? t(
                "Select a browser tab|只能共享浏览器标签页|タブを選択してください",
              )
            : ["memory", "overload", "stalled"].includes(d.videoError)
              ? t(
                  "Playback limit reached. Reconnect at a lower resolution.|播放受限，请重新连接并选择较低分辨率。|低い解像度で再接続してください。",
                )
              : d.videoError || ref.signal === "black"
                ? t(
                    "Video unavailable or protected|画面不可用或受保护|映像取得不可",
                  ) + (d.videoError ? " · " + d.videoError : "")
                : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
}
