export {};
const wide = location.hash === "#console",
  main = document.querySelector("main")!;
document.body.classList.toggle("wide", wide);
const lang =
  localStorage.lang ??
  (navigator.language.startsWith("zh")
    ? "1"
    : navigator.language.startsWith("ja")
      ? "2"
      : "0");
const t = (s: string) => s.split("|")[lang] ?? s.split("|")[0];
const el = (id: string) => document.getElementById(id)!;
const btn = (key: string, label: string, cls = "") =>
  '<button class="' +
  cls +
  '" data-key="' +
  key +
  '">' +
  t(label) +
  "</button>";
const select = (
  id: string,
  values: string[],
  labels: string[],
  value: string,
) =>
  '<select aria-label="' +
  id +
  '" id="' +
  id +
  '">' +
  values
    .map(
      (v, i) =>
        '<option value="' +
        v +
        '" ' +
        (v === value ? "selected" : "") +
        ">" +
        t(labels[i]) +
        "</option>",
    )
    .join("") +
  "</select>";
const theme = localStorage.theme ?? "system";
document.documentElement.lang = ["en", "zh", "ja"][lang];
document.documentElement.classList.toggle(
  "light",
  theme === "light" ||
    (theme === "system" && matchMedia("(prefers-color-scheme:light)").matches),
);
main.innerHTML = `<header><img src="32.png" alt=""><strong>CastPhase</strong><i></i>${wide ? "" : btn("console", "Console|控制台|コンソール")}${select("language", ["0", "1", "2"], ["EN", "中文", "日本語"], lang)}</header>
<div role="alert" id="error"></div><div id="guide"></div>
${wide ? "" : `<nav>${btn("add", "Connect this tab|连接当前页|このタブを接続", "primary")}<label><input id="visual" type="checkbox" ${localStorage.visual === "true" ? "checked" : ""}>${t("Include video|包含画面|映像も取得")}</label></nav>`}
<div id="controls"><nav>${select("mode", ["audio", "video", "hybrid"], ["Background|背景声|環境音", "Visual|画面|映像", "Hybrid|混合分析|両方"], "audio")}
${select("route", ["mix", "replace", "monitor"], ["Mix|混音|ミックス", "Commentary|仅解说|解説のみ", "Reference|仅参考|基準のみ"], "mix")}${btn("reset", "Reacquire|重新匹配|再検出")}<i></i>${btn("stop", "Stop all|全部停止|すべて停止", "danger")}</nav></div>
<div id="tracks"></div>
${wide ? `<section id="mix"><div class="row"><b>${t("MASTER OUTPUT|总输出|マスター")}</b><i></i>${btn("save", "Save site mix|保存站点混音|サイト別保存")}${btn("forget", "Forget|清除|削除")}${btn("load", "Recall|载入|読込")}${"selectAudioOutput" in navigator.mediaDevices ? btn("sink", "Output device|输出设备|出力先") : ""}</div><canvas id="fft" width="600" height="120"></canvas><small id="output"></small></section><details><summary>${t("Diagnostics & events|诊断和事件|診断とイベント")}</summary><pre id="diag"></pre>${btn("export", "Export JSON|导出 JSON|JSON 保存")}</details>` : ""}
<footer>${select("theme", ["system", "dark", "light"], ["System|跟随系统|自動", "Dark|深色|ダーク", "Light|浅色|ライト"], theme)}<i></i><span id="status"></span></footer>`;
let sources: any[] = [];
let previous = "?",
  report: any = {};
function chart(c: HTMLCanvasElement, series: number[][]) {
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 600, 120);
  series.forEach((data, j) => {
    g.strokeStyle = j ? "#ecae5e" : "#29bc98";
    g.lineWidth = 2;
    g.beginPath();
    const low = Math.min(0, ...data),
      span = Math.max(0.001, Math.max(0, ...data) - low);
    let draw = false;
    data.forEach((x, i) => {
      if (x == null) {
        draw = false;
        return;
      }
      const u = (i * 599) / (data.length - 1 || 1),
        v = 110 - ((x - low) / span) * 100;
      if (draw) g.lineTo(u, v);
      else g.moveTo(u, v);
      draw = true;
    });
    g.stroke();
  });
}
function render(d: any) {
  sources = d.sources;
  const key = d.ref + ":" + d.sources.map((s: any) => s.id).join();
  const changed = previous !== key;
  previous = key;
  el("controls").hidden = !d.ref;
  el("status").textContent = d.ref
    ? d.state + " · " + d.rate + " Hz"
    : t("Idle · local only|空闲 · 仅本地|待機中 · ローカル");
  if (changed) {
    el("guide").innerHTML =
      d.sources.length >= 2
        ? ""
        : "<section><b>" +
          (d.ref ? "02 / 02" : "01 / 02") +
          "</b><h2>" +
          t(
            d.ref
              ? "Add commentary|添加解说|解説を追加"
              : "Choose your picture|选择参考画面|基準映像を選択",
          ) +
          "</h2>" +
          t(
            d.ref
              ? "Open the other playing tab and connect it with Alt+Shift+U. Common game or crowd sounds drive matching. Commentary stays audible. Check lip sync before muting the reference.|在另一个正在播放的标签页按 Alt+Shift+U 并连接。按共同的比赛或现场背景声匹配，保留解说原声，请核对画面后再静音参考源。|別の再生タブで Alt+Shift+U を押して接続。共通音で自動検出します。同期を確認してください。"
              : "Play your video, then open CastPhase on that tab (Alt+Shift+U) and connect. For visual matching include video on both tabs.|播放视频，在该页按 Alt+Shift+U 打开扩展并连接。画面匹配需要两页都勾选包含画面。|動画を再生し Alt+Shift+U で接続。映像照合には両方の映像を取得してください。",
          ) +
          "</section>";
    el("tracks").replaceChildren();
  }
  for (const k of ["mode", "route"])
    if (d[k]) (el(k) as HTMLSelectElement).value = d[k];
  for (const s of d.sources) {
    const reference = s.id === d.ref;
    if (changed) {
      const card = document.createElement("article");
      card.id = "c" + s.id;
      card.dataset.id = s.id;
      card.innerHTML = `<div class="row"><b>${reference ? t("REFERENCE|参考画面|基準") : t("COMMENTARY|辅助解说|解説")}</b><i></i>${reference ? "" : btn("ref", "Set reference|设为参考|基準にする")}${btn("remove", "Release|断开|解除")}</div><h2></h2>
 <div class="row"><output></output><i></i><strong></strong></div><p></p>
 <meter aria-label="Peak" max="1"></meter><small></small>
 <div class="row"><label>${t("Gain|增益|ゲイン")} <input type="range" data-key="volume" max="2" step=".01"></label>${btn("mute", "Mute|静音|消音")}${btn("solo", "Solo|独听|ソロ")}</div>
 ${reference ? "" : `<div class="row">${btn("auto", "Auto|自动|自動")}<label><span></span> <input type="number" min="-180000" max="180000" data-key="trim"> ms</label>${btn("seek", "Rewind reference|回退参考画面|基準を戻す")}</div><aside></aside>`}
 ${
   wide
     ? `<div class="row"><label>${t("Pan|声像|パン")} <input type="range" min="-1" max="1" step=".01" data-key="pan"></label>${btn("mono", "Mono|单声道|モノ")}${btn("normalize", "Level RMS|均衡响度|音量補正")}${s.visual ? '<label>Crop % <input data-key="crop" type="number" min="0" max="40"></label>' : ""}</div>
 <canvas width="600" height="120"></canvas><small>${t("Input waveform|输入波形|入力波形")}</small>
 ${reference ? "" : '<canvas width="600" height="120"></canvas><small>' + t("Offset / score · scaled separately|偏移 / 评分 · 独立缩放|差 / スコア · 個別スケール") + "</small>"}`
     : ""
 }`;
      card.querySelector("h2")!.textContent = s.title;
      el("tracks").append(card);
    }
    const card = el("c" + s.id),
      q = (name: string) => card.querySelector(name) as HTMLElement;
    q("h2").textContent = s.title;
    q("output").textContent = s.applied.toFixed(1) + " ms";
    q("strong").textContent =
      d.state !== "running"
        ? d.state
        : reference
          ? t("Reference|参考|基準")
          : s.target > s.available * 1000
            ? t("Buffering|缓冲中|蓄積中") +
              " " +
              Math.ceil(s.target / 1000 - s.available) +
              " s"
            : !s.auto
              ? t("Manual|手动|手動")
              : s.conflict
                ? t("Conflict|证据冲突|不一致")
                : !s.stable
                  ? t("Analyzing|分析中|解析中")
                  : s.ms < 0
                    ? t("Behind|解说落后|遅延")
                    : Math.abs(s.target - s.applied) > 1
                      ? t("Correcting|校正中|調整中")
                      : t("Locked|已锁定|同期中");
    q("p").textContent =
      t("Buffer|缓冲|バッファ") +
      " " +
      s.available.toFixed(1) +
      " / 180 s · " +
      t("Target|目标|目標") +
      " " +
      Math.round(s.target) +
      " ms";
    (q("meter") as HTMLMeterElement).value = s.peak ?? 0;
    q("small").textContent =
      "RMS " +
      (20 * Math.log10(s.rms || 0)).toFixed(1) +
      " dBFS · " +
      Math.round(s.volume * 100) +
      "%";
    if (!reference) {
      const trim = q("[data-key=trim]") as HTMLInputElement;
      trim.min = s.auto ? "-180000" : "0";
      q("span").textContent = t(
        s.auto ? "Trim|微调|微調整" : "Delay|延迟|遅延",
      );
      q("[data-key=seek]").hidden = !(s.stable && s.ms < 0);
      q("aside").textContent =
        (d.mode === "video"
          ? ""
          : s.audio?.background === false
            ? t("No steady background · |未检测到持续背景 · |環境音不足 · ")
            : s.audio?.method === "side"
              ? t("Center removed · |已消除居中声 · |中央音除去 · ")
              : t("Background mask · |背景声筛选 · |環境音抽出 · ")) +
        t("Estimate|估算|推定") +
        " " +
        (s.ms?.toFixed(1) ?? "—") +
        " ms · " +
        t("Score ≠ probability|评分非概率|確率ではない") +
        " " +
        ((s.audio ?? s.video)?.score.toFixed(2) ?? "—") +
        (d.mode !== "audio" && !s.motion
          ? t(" · No motion| · 无有效画面变化| · 動きなし")
          : "") +
        (s.stable && s.ms < 0
          ? t(
              " · If DVR fails, pause the picture manually.| · 无法回退时请手动暂停画面。| · 手動で映像を一時停止。",
            )
          : "");
    }
    card.querySelectorAll<HTMLInputElement>("input").forEach((x) => {
      if (document.activeElement !== x) x.value = s[x.dataset.key!];
    });
    for (const k of ["mute", "solo", "mono", "normalize", "auto"])
      q("[data-key=" + k + "]")?.setAttribute("aria-pressed", String(!!s[k]));
    if (wide) {
      const charts = card.querySelectorAll("canvas");
      chart(charts[0], [s.wave ?? []]);
      if (charts[1])
        chart(
          charts[1],
          [0, 1].map((j) => s.history.map((x: number[]) => x[j])),
        );
    }
  }
  if (wide) {
    el("mix").hidden = !d.ref;
    if (d.ref) {
      chart(el("fft") as HTMLCanvasElement, [d.spectrum]);
      el("output").textContent =
        "FFT · 0–24 kHz   /   Peak " +
        (20 * Math.log10(d.outPeak)).toFixed(1) +
        " dBFS";
    }
    report = {
      ringMiB: (d.sources.length * 181 * 48000 * 8) / 1048576,
      outPeak: d.outPeak,
      context: d.state,
      Hz: d.rate,
      outputSeconds: d.latency,
      workerMs: d.cost,
      busy: d.busy,
      events: d.events,
      channels: d.sources.map((s: any) =>
        Object.fromEntries(
          "sampleRate channelCount t gaps available applied target audio video drift motion"
            .split(" ")
            .map((k) => [k, s[k]]),
        ),
      ),
    };
    el("diag").textContent = JSON.stringify(report, null, 2);
  }
}
async function call(cmd: string, extra = {}) {
  try {
    const data = await chrome.runtime.sendMessage({
      to: "host",
      cmd,
      ...extra,
    });
    if (data?.error || !data) throw Error(data?.error ?? "No response");
    render(data);
  } catch (e) {
    el("error").textContent = String(e);
  }
}
main.onclick = (e) => {
  const x = e.target as HTMLElement;
  if (x.tagName !== "BUTTON") return;
  const k = x.dataset.key!,
    id = Number(x.closest("article")?.dataset.id);
  el("error").textContent = "";
  if (k === "forget") {
    localStorage.removeItem("mix");
    el("error").textContent = t("Cleared|已清除|削除しました");
    return;
  }
  if (k === "save") {
    localStorage.mix = JSON.stringify(
      sources.map(({ site, volume, pan, trim, auto, mono, mute }) => ({
        site,
        volume,
        pan,
        trim,
        auto,
        mono,
        mute,
      })),
    );
    el("error").textContent = t("Saved locally|已本地保存|保存しました");
    return;
  }
  if (k === "load") {
    if (!localStorage.mix) {
      el("error").textContent = t("No saved mix|尚未保存|未保存");
      return;
    }
    void call("preset", { values: JSON.parse(localStorage.mix) });
    return;
  }
  if (k === "sink") {
    (navigator.mediaDevices as any)
      .selectAudioOutput()
      .then((x: MediaDeviceInfo) => call("sink", { value: x.deviceId }))
      .catch((e: Error) => (el("error").textContent = String(e)));
    return;
  }
  if (k === "console")
    return void chrome.tabs.create({ url: "index.html#console" });
  if (k === "export") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(report)]));
    a.download = "CastPhase.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return;
  }
  if (["mute", "solo", "mono", "normalize", "auto"].includes(k))
    void call("set", {
      id,
      key: k,
      value: x.getAttribute("aria-pressed") !== "true",
    });
  else void call(k, { id, visual: localStorage.visual === "true" });
};
main.onchange = (e) => {
  const x = e.target as HTMLInputElement;
  if (x.id === "language" || x.id === "theme") {
    localStorage[x.id === "language" ? "lang" : "theme"] = x.value;
    location.reload();
  } else if (x.id === "visual") localStorage.visual = x.checked;
  else if (x.id) void call(x.id, { value: x.value });
  else
    void call("set", {
      id: Number(x.closest("article")!.dataset.id),
      key: x.dataset.key,
      value: x.valueAsNumber,
    });
};
void call("get");
setInterval(() => void call("get"), 350);
