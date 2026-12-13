import { labels, type Health } from "./health";
import type { Edit } from "./timing";
import { devices, findMix, saveMix, recall } from "./library";
import { compact, recovery } from "./compact";
import { mountAlignment } from "./alignment";
const timelines = new WeakMap<HTMLElement, ReturnType<typeof mountAlignment>>();
import { chart } from "./charts";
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
document.documentElement.lang = ["en", "zh", "ja"][lang];
const collections = ["Signature", "Studio", "Future"]
  .map(
    (name) =>
      `<label class="choice"><input type="radio" name="collection" value="${name.toLowerCase()}"><span data-preview="${name.toLowerCase()}"><i></i>${name}</span></label>`,
  )
  .join("");
main.innerHTML = `<header><img src="32.png" alt=""><strong>CastPhase</strong><i></i>${wide ? "" : btn("console", "Console|控制台|コンソール")}${select("language", ["0", "1", "2"], ["EN", "中文", "日本語"], lang)}</header>
<div role="alert" id="error"></div><div id="guide"></div>
${wide ? "" : `<nav>${btn("add", "Connect this tab|连接当前页|このタブを接続", "primary")}<label><input id="visual" type="checkbox" ${localStorage.visual === "true" ? "checked" : ""}>${t("Include video|包含画面|映像も取得")}</label></nav>`}
<div id="controls"><nav>${select("mode", ["audio", "video", "hybrid"], ["Background|背景声|環境音", "Visual|画面|映像", "Hybrid|混合分析|両方"], "audio")}
${select("route", ["mix", "replace", "monitor"], ["Mix|混音|ミックス", "Commentary|仅解说|解説のみ", "Reference|仅参考|基準のみ"], "mix")}${btn("reset", "Reacquire|重新匹配|再検出")}<i></i>${btn("stop", "Stop all|全部停止|すべて停止", "danger")}</nav></div>
<div id="tracks"></div>
${wide ? `<section id="mix"><div class="row"><b>${t("MASTER OUTPUT|总输出|マスター")}</b><i></i>${btn("save", "Save site mix|保存站点混音|サイト別保存")}${btn("forget", "Forget all|清除全部|全削除")}${btn("load", "Recall|载入|読込")}${"selectAudioOutput" in navigator.mediaDevices ? btn("sink", "Output device|输出设备|出力先") : ""}</div><canvas aria-label="FFT" id="fft" width="600" height="120"></canvas><small id="output"></small></section><details><summary>${t("Diagnostics & events|诊断和事件|診断とイベント")}</summary><pre id="diag"></pre>${btn("export", "Export JSON|导出 JSON|JSON 保存")}</details>` : ""}
<footer><label>${t("Appearance|外观|外観")} ${select("theme", ["system", "dark", "light"], ["System|跟随系统|自動", "Dark|深色|ダーク", "Light|浅色|ライト"], "system")}</label><i></i><span id="status"></span>
<fieldset><legend>${t("Color collection|配色主题|カラー")}</legend>${collections}</fieldset></footer>`;
const quick = wide ? null : compact(t, call),
  recover = recovery(t, call);
const browse = devices(
  t,
  wide ? document.querySelector("footer")! : el("syncDetails"),
);
let current: any;
el("controls").insertAdjacentHTML(
  "beforeend",
  '<div class="row" id="verification">' +
    btn("check", "Check sync|检查同步|同期を確認") +
    '<small role="status"></small></div>',
);
const prefs = wide ? document.querySelector("footer")! : el("prefs");
prefs.insertAdjacentHTML(
  "beforeend",
  '<label><input type="checkbox" id="remember">' +
    t(
      "Recall saved mix on pairing|配对后载入已保存混音|接続時に保存済みミックスを使用",
    ) +
    "</label>",
);
(el("remember") as HTMLInputElement).checked = localStorage.remember === "true";
let sources: any[] = [];
let previous = "?",
  report: any = {};
function render(d: any) {
  if (sources.length > d.sources.length) {
    el("error").removeAttribute("data-note");
    el("error").textContent = t(
      "Source disconnected. Reopen CastPhase on that tab.|来源已断开，请在原标签页重新授权。|切断されました。元のタブで再接続してください。",
    );
  }
  current = d;
  browse(d);
  sources = d.sources;
  const checks = sources.filter((s) => s.id !== d.ref && s.check);
  el("verification").hidden = sources.length < 2;
  const checking = checks.some((s) => s.check.pending);
  el("verification").querySelector("button")!.disabled =
    checking ||
    sources.some((s) => s.interrupted) ||
    (d.viewer && !d.viewer.playing) ||
    d.correction?.result === "verifying" ||
    ["checking", "pause", "seek", "verify", "slow"].includes(
      d.correction?.phase,
    );
  el("verification").querySelector("small")!.textContent = checks
    .map(
      (s, i) =>
        (checks.length > 1 ? i + 1 + " · " : "") +
        (s.check.pending
          ? t("Checking…|复核中…|確認中")
          : s.check.residual == null
            ? t("Insufficient evidence|证据不足|証拠不足")
            : t("Last residual |上次残差 |前回の差 ") +
              Math.round(s.check.residual) +
              " ms"),
    )
    .join(" / ");

  const key = d.ref + ":" + d.sources.map((s: any) => s.instance).join();
  const changed = previous !== key;
  previous = key;
  el("controls").hidden = !d.ref;
  (el("route") as HTMLSelectElement).disabled = sources.length < 2;
  const add = main.querySelector<HTMLButtonElement>("[data-key=add]");
  if (add && !add.disabled) {
    add.textContent = t(
      !d.ref
        ? "Use this picture|使用这个画面|映像に設定"
        : sources.length === 1
          ? "Use this commentary|使用这个解说|解説に設定"
          : "Add this commentary|添加当前页为解说|この解説を追加",
    );
    add.classList.toggle("primary", sources.length < 2);
  }
  main.classList.toggle("paired", sources.length > 1);
  el("status").textContent = d.ref
    ? t(labels[d.sessionHealth as Health][1]) +
      " · " +
      d.rate +
      " Hz" +
      (d.highLoad ? " · " + t("High load|高负载|高負荷") : "")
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
              ? "Open CastPhase in the commentary tab. Keep both players unmuted.|在解说页打开 CastPhase，两个播放器都保持有声。|解説のタブで開き、両方の音声をオンにしてください。"
              : "Play the video with sound. Open CastPhase there with Alt+Shift+U.|播放带声音的视频，在该页按 Alt+Shift+U。|動画を音声付きで再生し、Alt+Shift+U で開きます。",
          ) +
          "</section>";
    el("tracks").replaceChildren();
  }
  for (const k of ["mode", "route"])
    if (d[k]) (el(k) as HTMLSelectElement).value = d[k];
  let auxIndex = 0;
  for (const s of d.sources) {
    const reference = s.id === d.ref;
    if (changed) {
      const card = document.createElement("article");
      card.id = "c" + s.id;
      card.dataset.id = s.id;
      const index = reference ? 0 : ++auxIndex;
      const ink = reference
        ? "waveform-reference"
        : index === 1
          ? "waveform-commentary"
          : "aux-" + (1 + ((index - 2) % 5));
      card.style.setProperty("--source", "var(--" + ink + ")");
      card.style.setProperty(
        "--source-label",
        reference
          ? "var(--secondary-text)"
          : index === 1
            ? "var(--accent-text)"
            : "var(--source)",
      );
      card.style.setProperty(
        "--pattern",
        index < 2 ? "0 0" : ["7 2", "3 2", "8 2 2 2"][(index - 2) % 3],
      );
      card.dataset.role = reference ? "reference" : "commentary";

      card.innerHTML = `<div class="row"><b>${reference ? t("REFERENCE|参考画面|基準") : t("COMMENTARY|辅助解说|解説") + " " + String(index).padStart(2, "0")}</b><i></i>${reference ? "" : btn("ref", sources.length === 2 ? "Swap|交换|入れ替え" : "Set reference|设为参考|基準にする")}${btn("remove", "Release|断开|解除")}</div><h2></h2>
 <div class="row"><output></output><i></i><strong></strong></div><p></p>
 <meter aria-label="Peak" max="1"></meter><small></small><em></em>
 <div class="row"><label>${t("Gain|增益|ゲイン")} <input type="range" data-key="volume" max="2" step=".01"></label>${btn("mute", "Mute|静音|消音")}${btn("solo", "Solo|独听|ソロ")}</div>
 ${reference ? "" : `<div class="row">${btn("auto", "Auto|自动|自動")}${wide ? '<label><span></span> <input type="number" min="-180000" max="180000" data-key="trim"> ms</label>' : '<div class="align"></div>'}${btn("seek", "Rewind reference|回退参考画面|基準を戻す")}</div><aside></aside>`}
 ${
   wide
     ? `<div class="row"><label>${t("Pan|声像|パン")} <input type="range" min="-1" max="1" step=".01" data-key="pan"></label>${btn("mono", "Mono|单声道|モノ")}${btn("normalize", "Level RMS|均衡响度|音量補正")}${s.visual ? '<label>Crop % <input data-key="crop" type="number" min="0" max="40"></label>' : ""}</div>
 ${
   reference
     ? ""
     : `<details class="focusMix"><summary>${t("Voice focus · experimental|解说增强 · 实验性|音声強調 · 試験版")}</summary>
 <p>${t("Center speech band. Centered effects and mono sound can leak through.|提取居中人声频段，单声道和居中音效可能混入。|中央音声帯域。モノラル音や効果音も含まれます。")}</p>
 <div class="row"><label>${t("Voice|解说人声|音声")} <input type="range" data-key="voice" min="0" max="2" step=".01"></label><small class="voiceValue"></small></div>
 <div class="row"><label>${t("Background|解说背景|背景音")} <input type="range" data-key="bed" min="0" max="1" step=".01"></label><small class="bedValue"></small></div></details>`
 }
 <canvas width="600" height="120"></canvas><small>${t("Input waveform|输入波形|入力波形")}</small>
 ${reference ? "" : '<canvas width="600" height="120"></canvas><small class="legend">' + t("Offset|偏移|差") + " <span>" + t("Score|评分|スコア") + "</span> · " + t("Independent scales|独立缩放|個別スケール") + "</small>"}`
     : ""
 }`;
      card.querySelector("h2")!.textContent = s.title;
      el("tracks").append(card);
      if (!wide) {
        const gain = card
          .querySelector("input[data-key=volume]")!
          .closest(".row")!;
        gain.classList.add("gain");
        const visit = document.createElement("button");
        visit.className = "visit";
        visit.textContent = t("Go to tab|前往标签页|タブへ移動");
        visit.onclick = async () => {
          const response = await chrome.runtime.sendMessage({
            to: "host",
            cmd: "visit",
            id: s.id,
          });
          if (response?.error)
            el("error").textContent = t(
              "Tab unavailable|标签页不可用|タブなし",
            );
        };
        card.append(visit);
        if (!reference) {
          card.firstElementChild!.append(card.querySelector("strong")!);
          const stats = document.createElement("dl");
          stats.className = "timing";
          for (const label of [
            "Applied delay|实际延迟|適用遅延",
            "Estimated residual|估计残差|推定残差",
            "Trim|人工补偿|微調整",
            "Audio history|可用音频|音声履歴",
          ]) {
            const dt = document.createElement("dt");
            dt.textContent = t(label);
            stats.append(dt, document.createElement("dd"));
          }
          card.querySelector("p")!.after(stats);
          const fold = document.createElement("details");
          fold.className = "fine";
          fold.innerHTML =
            "<summary>" + t("Fine adjustment|微调|微調整") + "</summary>";
          const row = card.querySelector(".align")!.parentElement!;
          row.before(fold);
          fold.append(row);
        }
      }
      if (!reference && !wide)
        timelines.set(
          card,
          mountAlignment(card, t, (op) => adjust(s, op)),
        );
    }
    const card = el("c" + s.id),
      q = (name: string) => card.querySelector(name) as HTMLElement;
    q("h2").textContent = s.title;
    q("output").textContent = s.applied.toFixed(1) + " ms";
    const status = q("strong");
    const setStatus = (tone: string, label: string) => {
      status.dataset.tone = tone;
      status.textContent = label;
    };
    const [tone, label] = labels[s.condition as keyof typeof labels];
    setStatus(
      tone,
      t(label) +
        (s.condition === "buffering" && s.target > s.available * 1000
          ? " " + Math.ceil(s.target / 1000 - s.available) + " s"
          : ""),
    );
    if (
      s.condition === "acquiring" &&
      d.mode === "video" &&
      (!s.visual || !sources.find((a) => a.id === d.ref)?.visual)
    )
      setStatus(
        tone,
        t("Connect both with video|两路需开启画面|両方の映像が必要"),
      );
    q("p").textContent =
      t("Buffer|缓冲|バッファ") +
      " " +
      s.available.toFixed(1) +
      " / " +
      (s.pages - 1) +
      " s · " +
      t("Target|目标|目標") +
      " " +
      Math.round(s.target) +
      " ms";
    if (!wide && reference) q("output").textContent = t("Picture|画面|映像");
    const meter = q("meter") as HTMLMeterElement;
    meter.value = s.peak ?? 0;
    meter.dataset.level =
      s.peak >= 1 ? "clip" : s.peak >= 0.8 ? "warning" : "normal";
    q("em").textContent =
      s.peak >= 1
        ? t("Clip|削波|クリップ")
        : s.peak >= 0.8
          ? t("High|偏高|高レベル")
          : "";
    q("small").textContent =
      "RMS " +
      (20 * Math.log10(s.rms || 0)).toFixed(1) +
      " dBFS · " +
      Math.round(s.volume * 100) +
      "%";
    if (!reference) {
      if (!wide)
        timelines.get(card)?.(
          d.viewer?.outputDelay
            ? { ...s, base: s.signed + d.viewer.outputDelay }
            : s,
        );
      else {
        const trim = q("[data-key=trim]") as HTMLInputElement;
        trim.min = s.auto ? "-180000" : "0";
        q("label span").textContent = t(
          s.auto ? "Trim|微调|微調整" : "Delay|延迟|遅延",
        );
      }
      if (!wide) {
        const values = [
          s.applied.toFixed(1) + " ms",
          s.residual == null ? "—" : Math.round(s.residual) + " ms",
          s.auto ? Math.round(s.trim) + " ms" : "—",
          s.available.toFixed(1) + " / " + (s.pages - 1) + " s",
        ];
        card
          .querySelectorAll("dd")
          .forEach((dd, i) => (dd.textContent = values[i]));
      }
      q("[data-key=seek]").textContent =
        t("Rewind picture|回退画面|映像を戻す") +
        " " +
        (Math.abs(s.ms ?? 0) / 1000).toFixed(2) +
        " s";
      q("[data-key=seek]").hidden =
        !wide || !(!d.viewer && s.confirmed && s.ms < -80);
      q("aside").textContent =
        (d.mode === "video"
          ? ""
          : s.audio?.background === false
            ? t("No steady background · |未检测到持续背景 · |環境音不足 · ")
            : ["side", "cross"].includes(s.audio?.method)
              ? t("Center removed · |已消除居中声 · |中央音除去 · ")
              : s.audio?.method === "broadband"
                ? t("Broadband agreement · |宽频背景一致 · |広帯域一致 · ")
                : t("Background mask · |背景声筛选 · |環境音抽出 · ")) +
        t("Estimate|估算|推定") +
        " " +
        (s.ms?.toFixed(1) ?? "—") +
        " ms · " +
        t("Score ≠ probability|评分非概率|確率ではない") +
        " " +
        (s.confidence?.toFixed(2) ?? "—") +
        (d.mode !== "audio" && !s.motion
          ? t(" · No motion| · 无有效画面变化| · 動きなし")
          : "") +
        (!d.viewer && s.confirmed && s.ms < -80
          ? t(
              " · If DVR fails, pause the picture manually.| · 无法回退时请手动暂停画面。| · 手動で映像を一時停止。",
            )
          : "");
    }
    if (!wide && !reference)
      q("aside").textContent =
        !d.viewer && s.confirmed && s.ms < -80
          ? t("Picture ahead|画面超前|映像が先行")
          : s.conflict
            ? t(
                "Audio and video disagree|声音和画面不一致|音声と映像が一致しません",
              )
            : s.auto && !s.stable
              ? t(
                  d.mode === "video"
                    ? "Looking for shared motion|寻找共同画面|共通映像を検出中"
                    : "Listening for shared background sound|识别共同背景声|共通の環境音を検出中",
                )
              : s.auto
                ? t("Estimate|估算|推定") +
                  " " +
                  (s.ms / 1000).toFixed(3) +
                  " s"
                : "";
    if (!reference && s.auto) {
      q("p").textContent +=
        " · " +
        t("Residual|残差|残差") +
        " " +
        (s.residual == null ? "—" : Math.round(s.residual) + " ms") +
        " · " +
        t("Trim|微调|微調整") +
        " " +
        Math.round(s.trim) +
        " ms";
    }
    card.querySelectorAll<HTMLInputElement>("input").forEach((x) => {
      if (x.type !== "text" && document.activeElement !== x)
        x.value = s[x.dataset.key!];
    });
    for (const k of ["mute", "solo", "mono", "normalize", "auto"])
      q("[data-key=" + k + "]")?.setAttribute("aria-pressed", String(!!s[k]));
    if (wide) {
      if (!reference)
        for (const k of ["voice", "bed"])
          q("." + k + "Value").textContent = Math.round(s[k] * 100) + "%";
      const charts = card.querySelectorAll("canvas");
      charts.forEach((c) =>
        c.setAttribute("aria-label", c.nextElementSibling!.textContent!),
      );
      chart(charts[0], [s.wave ?? []]);
      if (charts[1])
        chart(
          charts[1],
          [0, 1].map((j) => s.history.map((x: number[]) => x[j])),
        );
    }
  }
  quick?.(d);
  recover(d);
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
      viewer: d.viewer,
      correction: d.correction,
      masterVolume: d.masterVolume,
      ringMiB: d.ringMiB,
      maxSources: d.maxSources,
      mediaBudgetMiB: d.mediaBudgetMiB,
      sessionHealth: d.sessionHealth,
      highLoad: d.highLoad,
      generation: d.generation,
      request: d.request,
      epoch: d.epoch,
      outPeak: d.outPeak,
      context: d.state,
      Hz: d.rate,
      outputSeconds: d.latency,
      workerMs: d.cost,
      busy: d.busy,
      events: d.events,
      channels: d.sources.map((s: any) =>
        Object.fromEntries(
          "condition confirmed executed ms committed trim residual confidence evidenceAge evidenceLimit check resolution sampleRate channelCount t gaps pages available applied target audio video drift motion"
            .split(" ")
            .map((k) => [k, s[k]]),
        ),
      ),
    };
    el("diag").textContent = JSON.stringify(report, null, 2);
  }
}
const client = crypto.randomUUID();
let seq = 0,
  revision = 0,
  queue = Promise.resolve();
function adjust(s: any, op: Edit) {
  return call("align", {
    op,
    id: s.id,
    instance: s.instance,
    client,
    seq: ++seq,
  });
}
function call(cmd: string, extra = {}): Promise<void> {
  if (cmd === "set" && "id" in extra)
    extra = {
      ...extra,
      instance: sources.find((s) => s.id === (extra as any).id)?.instance,
    };
  queue = queue.then(() => dispatch(cmd, extra));
  return queue;
}
async function dispatch(cmd: string, extra: any) {
  try {
    const data = await chrome.runtime.sendMessage({
      to: "host",
      compact: !wide,
      cmd,
      ...extra,
    });
    if (data?.error || !data) throw Error(data?.error ?? "No response");
    if (cmd === "align" && data.ack !== extra.seq)
      throw Error(t("Adjustment expired|调整已过期|操作が無効です"));
    if (
      data.revision &&
      data.revision <= revision &&
      data.session === current?.session
    )
      return;
    if (el("error").dataset.poll) {
      el("error").textContent = "";
      delete el("error").dataset.poll;
    }
    revision = data.revision ?? 0;
    if (cmd === "stop" || cmd === "remove") sources = [];
    render(data);
    if (cmd === "add" && data.sources.length > 1) {
      const preset = findMix(data);
      if (preset && localStorage.remember === "true") {
        await dispatch("preset", preset);
        if (preset.control && data.policy !== "auto") {
          el("error").dataset.note = "true";
          el("error").textContent = t(
            "Saved player preference requires fresh consent.|上次使用了自动画面调整，本次需重新授权。|映像の自動調整には再許可が必要です。",
          );
        }
      }
    }
  } catch (e) {
    el("error").removeAttribute("data-note");
    if (cmd === "get") {
      if (el("error").textContent) return;
      el("error").dataset.poll = "1";
    } else delete el("error").dataset.poll;
    const reason = String(e).replace(/^(Error: )+/, "");
    if (
      ["Preset mapping changed", "Stale adjustment", "Stale source"].includes(
        reason,
      )
    ) {
      el("error").textContent = t(
        "Sources changed. Try again.|来源已变化，请重新操作。|入力が変わりました。再試行してください。",
      );
      return;
    }
    el("error").textContent =
      reason === "Source limit"
        ? t(
            "Four sources connected. Release one to continue.|最多连接四路，请先断开一路。|最大4入力です。1つ解除してください。",
          )
        : reason === "Open CastPhase on a media tab"
          ? t(
              "Open CastPhase on the tab playing your media.|请在正在播放媒体的标签页打开 CastPhase。|再生中のタブで CastPhase を開いてください。",
            )
          : reason;
  }
}
main.onclick = (e) => {
  const x = (e.target as Element).closest("button");
  if (!x?.dataset.key) return;
  const k = x.dataset.key!,
    id = Number(x.closest("article")?.dataset.id);
  el("error").textContent = "";
  el("error").removeAttribute("data-note");
  if (k === "add") {
    const button = x as HTMLButtonElement;
    button.disabled = true;
    button.textContent = t("Connecting…|连接中…|接続中…");
    const hd = !sources.length && (el("hd") as HTMLInputElement).checked;
    void call("add", {
      hd,
      quality: localStorage.quality || "source",
      control: !sources.length && (el("control") as HTMLInputElement).checked,
      visual: hd || localStorage.visual === "true",
    }).finally(() => {
      button.disabled = false;
      void call("get");
    });
    return;
  }
  if (k === "forget") {
    localStorage.removeItem("mix");
    el("error").dataset.note = "true";
    el("error").textContent = t("Cleared|已清除|削除しました");
    return;
  }
  if (k === "save") {
    if (!saveMix(current)) {
      el("error").textContent = t(
        "Reconnect before saving|请重新连接后再保存|再接続してください",
      );
      return;
    }
    el("error").dataset.note = "true";
    el("error").textContent = t("Saved locally|已本地保存|保存しました");
    return;
  }
  if (k === "load") {
    if (!recall(current, t, (m) => void call("preset", m))) {
      el("error").textContent = t("No saved mix|尚未保存|未保存");
      return;
    }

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
  if (k === "auto") {
    void adjust(
      sources.find((s) => s.id === id),
      { kind: "toggle", value: 0 },
    );
    return;
  }
  if (["mute", "solo", "mono", "normalize"].includes(k))
    void call("set", {
      id,
      key: k,
      value: x.getAttribute("aria-pressed") !== "true",
    });
  else void call(k, { id, visual: localStorage.visual === "true" });
};
main.onchange = (e) => {
  const x = e.target as HTMLInputElement;
  if (x.id === "remember") {
    localStorage.remember = String(x.checked);
    return;
  }
  if (x.id === "quality") {
    localStorage.quality = x.value;
    return;
  }
  if (x.type === "text") return;
  if (["master", "control", "hd"].includes(x.id)) return;
  if (x.id === "theme" || x.name === "collection") return;
  if (x.id === "language") {
    localStorage.lang = x.value;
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
let polling = false;
setInterval(() => {
  if (!polling) {
    polling = true;
    void call("get").finally(() => {
      polling = false;
    });
  }
}, 350);
