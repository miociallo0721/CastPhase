"use strict";
(() => {
  // src/ui.ts
  var wide = location.hash === "#console";
  var main = document.querySelector("main");
  document.body.classList.toggle("wide", wide);
  var lang = localStorage.lang ?? (navigator.language.startsWith("zh") ? "1" : navigator.language.startsWith("ja") ? "2" : "0");
  var t = (s) => s.split("|")[lang] ?? s.split("|")[0];
  var el = (id) => document.getElementById(id);
  var btn = (key, label, cls = "") => '<button class="' + cls + '" data-key="' + key + '">' + t(label) + "</button>";
  var select = (id, values, labels, value) => '<select aria-label="' + id + '" id="' + id + '">' + values.map(
    (v, i) => '<option value="' + v + '" ' + (v === value ? "selected" : "") + ">" + t(labels[i]) + "</option>"
  ).join("") + "</select>";
  var theme = localStorage.theme ?? "system";
  document.documentElement.lang = ["en", "zh", "ja"][lang];
  document.documentElement.classList.toggle(
    "light",
    theme === "light" || theme === "system" && matchMedia("(prefers-color-scheme:light)").matches
  );
  main.innerHTML = `<header><img src="32.png" alt=""><strong>CastPhase</strong><i></i>${wide ? "" : btn("console", "Console|\u63A7\u5236\u53F0|\u30B3\u30F3\u30BD\u30FC\u30EB")}${select("language", ["0", "1", "2"], ["EN", "\u4E2D\u6587", "\u65E5\u672C\u8A9E"], lang)}</header>
<div role="alert" id="error"></div><div id="guide"></div>
${wide ? "" : `<nav>${btn("add", "Connect this tab|\u8FDE\u63A5\u5F53\u524D\u9875|\u3053\u306E\u30BF\u30D6\u3092\u63A5\u7D9A", "primary")}<label><input id="visual" type="checkbox" ${localStorage.visual === "true" ? "checked" : ""}>${t("Include video|\u5305\u542B\u753B\u9762|\u6620\u50CF\u3082\u53D6\u5F97")}</label></nav>`}
<div id="controls"><nav>${select("mode", ["audio", "video", "hybrid"], ["Background|\u80CC\u666F\u58F0|\u74B0\u5883\u97F3", "Visual|\u753B\u9762|\u6620\u50CF", "Hybrid|\u6DF7\u5408\u5206\u6790|\u4E21\u65B9"], "audio")}
${select("route", ["mix", "replace", "monitor"], ["Mix|\u6DF7\u97F3|\u30DF\u30C3\u30AF\u30B9", "Commentary|\u4EC5\u89E3\u8BF4|\u89E3\u8AAC\u306E\u307F", "Reference|\u4EC5\u53C2\u8003|\u57FA\u6E96\u306E\u307F"], "mix")}${btn("reset", "Reacquire|\u91CD\u65B0\u5339\u914D|\u518D\u691C\u51FA")}<i></i>${btn("stop", "Stop all|\u5168\u90E8\u505C\u6B62|\u3059\u3079\u3066\u505C\u6B62", "danger")}</nav></div>
<div id="tracks"></div>
${wide ? `<section id="mix"><div class="row"><b>${t("MASTER OUTPUT|\u603B\u8F93\u51FA|\u30DE\u30B9\u30BF\u30FC")}</b><i></i>${btn("save", "Save site mix|\u4FDD\u5B58\u7AD9\u70B9\u6DF7\u97F3|\u30B5\u30A4\u30C8\u5225\u4FDD\u5B58")}${btn("forget", "Forget|\u6E05\u9664|\u524A\u9664")}${btn("load", "Recall|\u8F7D\u5165|\u8AAD\u8FBC")}${"selectAudioOutput" in navigator.mediaDevices ? btn("sink", "Output device|\u8F93\u51FA\u8BBE\u5907|\u51FA\u529B\u5148") : ""}</div><canvas id="fft" width="600" height="120"></canvas><small id="output"></small></section><details><summary>${t("Diagnostics & events|\u8BCA\u65AD\u548C\u4E8B\u4EF6|\u8A3A\u65AD\u3068\u30A4\u30D9\u30F3\u30C8")}</summary><pre id="diag"></pre>${btn("export", "Export JSON|\u5BFC\u51FA JSON|JSON \u4FDD\u5B58")}</details>` : ""}
<footer>${select("theme", ["system", "dark", "light"], ["System|\u8DDF\u968F\u7CFB\u7EDF|\u81EA\u52D5", "Dark|\u6DF1\u8272|\u30C0\u30FC\u30AF", "Light|\u6D45\u8272|\u30E9\u30A4\u30C8"], theme)}<i></i><span id="status"></span></footer>`;
  var sources = [];
  var previous = "?";
  var report = {};
  function chart(c, series) {
    const g = c.getContext("2d");
    g.clearRect(0, 0, 600, 120);
    series.forEach((data, j) => {
      g.strokeStyle = j ? "#ecae5e" : "#29bc98";
      g.lineWidth = 2;
      g.beginPath();
      const low = Math.min(0, ...data), span = Math.max(1e-3, Math.max(0, ...data) - low);
      let draw = false;
      data.forEach((x, i) => {
        if (x == null) {
          draw = false;
          return;
        }
        const u = i * 599 / (data.length - 1 || 1), v = 110 - (x - low) / span * 100;
        if (draw) g.lineTo(u, v);
        else g.moveTo(u, v);
        draw = true;
      });
      g.stroke();
    });
  }
  function render(d) {
    sources = d.sources;
    const key = d.ref + ":" + d.sources.map((s) => s.id).join();
    const changed = previous !== key;
    previous = key;
    el("controls").hidden = !d.ref;
    el("status").textContent = d.ref ? d.state + " \xB7 " + d.rate + " Hz" : t("Idle \xB7 local only|\u7A7A\u95F2 \xB7 \u4EC5\u672C\u5730|\u5F85\u6A5F\u4E2D \xB7 \u30ED\u30FC\u30AB\u30EB");
    if (changed) {
      el("guide").innerHTML = d.sources.length >= 2 ? "" : "<section><b>" + (d.ref ? "02 / 02" : "01 / 02") + "</b><h2>" + t(
        d.ref ? "Add commentary|\u6DFB\u52A0\u89E3\u8BF4|\u89E3\u8AAC\u3092\u8FFD\u52A0" : "Choose your picture|\u9009\u62E9\u53C2\u8003\u753B\u9762|\u57FA\u6E96\u6620\u50CF\u3092\u9078\u629E"
      ) + "</h2>" + t(
        d.ref ? "Open the other playing tab and connect it with Alt+Shift+U. Common game or crowd sounds drive matching. Commentary stays audible. Check lip sync before muting the reference.|\u5728\u53E6\u4E00\u4E2A\u6B63\u5728\u64AD\u653E\u7684\u6807\u7B7E\u9875\u6309 Alt+Shift+U \u5E76\u8FDE\u63A5\u3002\u6309\u5171\u540C\u7684\u6BD4\u8D5B\u6216\u73B0\u573A\u80CC\u666F\u58F0\u5339\u914D\uFF0C\u4FDD\u7559\u89E3\u8BF4\u539F\u58F0\uFF0C\u8BF7\u6838\u5BF9\u753B\u9762\u540E\u518D\u9759\u97F3\u53C2\u8003\u6E90\u3002|\u5225\u306E\u518D\u751F\u30BF\u30D6\u3067 Alt+Shift+U \u3092\u62BC\u3057\u3066\u63A5\u7D9A\u3002\u5171\u901A\u97F3\u3067\u81EA\u52D5\u691C\u51FA\u3057\u307E\u3059\u3002\u540C\u671F\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002" : "Play your video, then open CastPhase on that tab (Alt+Shift+U) and connect. For visual matching include video on both tabs.|\u64AD\u653E\u89C6\u9891\uFF0C\u5728\u8BE5\u9875\u6309 Alt+Shift+U \u6253\u5F00\u6269\u5C55\u5E76\u8FDE\u63A5\u3002\u753B\u9762\u5339\u914D\u9700\u8981\u4E24\u9875\u90FD\u52FE\u9009\u5305\u542B\u753B\u9762\u3002|\u52D5\u753B\u3092\u518D\u751F\u3057 Alt+Shift+U \u3067\u63A5\u7D9A\u3002\u6620\u50CF\u7167\u5408\u306B\u306F\u4E21\u65B9\u306E\u6620\u50CF\u3092\u53D6\u5F97\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
      ) + "</section>";
      el("tracks").replaceChildren();
    }
    for (const k of ["mode", "route"])
      if (d[k]) el(k).value = d[k];
    for (const s of d.sources) {
      const reference = s.id === d.ref;
      if (changed) {
        const card2 = document.createElement("article");
        card2.id = "c" + s.id;
        card2.dataset.id = s.id;
        card2.innerHTML = `<div class="row"><b>${reference ? t("REFERENCE|\u53C2\u8003\u753B\u9762|\u57FA\u6E96") : t("COMMENTARY|\u8F85\u52A9\u89E3\u8BF4|\u89E3\u8AAC")}</b><i></i>${reference ? "" : btn("ref", "Set reference|\u8BBE\u4E3A\u53C2\u8003|\u57FA\u6E96\u306B\u3059\u308B")}${btn("remove", "Release|\u65AD\u5F00|\u89E3\u9664")}</div><h2></h2>
 <div class="row"><output></output><i></i><strong></strong></div><p></p>
 <meter aria-label="Peak" max="1"></meter><small></small>
 <div class="row"><label>${t("Gain|\u589E\u76CA|\u30B2\u30A4\u30F3")} <input type="range" data-key="volume" max="2" step=".01"></label>${btn("mute", "Mute|\u9759\u97F3|\u6D88\u97F3")}${btn("solo", "Solo|\u72EC\u542C|\u30BD\u30ED")}</div>
 ${reference ? "" : `<div class="row">${btn("auto", "Auto|\u81EA\u52A8|\u81EA\u52D5")}<label><span></span> <input type="number" min="-180000" max="180000" data-key="trim"> ms</label>${btn("seek", "Rewind reference|\u56DE\u9000\u53C2\u8003\u753B\u9762|\u57FA\u6E96\u3092\u623B\u3059")}</div><aside></aside>`}
 ${wide ? `<div class="row"><label>${t("Pan|\u58F0\u50CF|\u30D1\u30F3")} <input type="range" min="-1" max="1" step=".01" data-key="pan"></label>${btn("mono", "Mono|\u5355\u58F0\u9053|\u30E2\u30CE")}${btn("normalize", "Level RMS|\u5747\u8861\u54CD\u5EA6|\u97F3\u91CF\u88DC\u6B63")}${s.visual ? '<label>Crop % <input data-key="crop" type="number" min="0" max="40"></label>' : ""}</div>
 <canvas width="600" height="120"></canvas><small>${t("Input waveform|\u8F93\u5165\u6CE2\u5F62|\u5165\u529B\u6CE2\u5F62")}</small>
 ${reference ? "" : '<canvas width="600" height="120"></canvas><small>' + t("Offset / score \xB7 scaled separately|\u504F\u79FB / \u8BC4\u5206 \xB7 \u72EC\u7ACB\u7F29\u653E|\u5DEE / \u30B9\u30B3\u30A2 \xB7 \u500B\u5225\u30B9\u30B1\u30FC\u30EB") + "</small>"}` : ""}`;
        card2.querySelector("h2").textContent = s.title;
        el("tracks").append(card2);
      }
      const card = el("c" + s.id), q = (name) => card.querySelector(name);
      q("h2").textContent = s.title;
      q("output").textContent = s.applied.toFixed(1) + " ms";
      q("strong").textContent = d.state !== "running" ? d.state : reference ? t("Reference|\u53C2\u8003|\u57FA\u6E96") : s.target > s.available * 1e3 ? t("Buffering|\u7F13\u51B2\u4E2D|\u84C4\u7A4D\u4E2D") + " " + Math.ceil(s.target / 1e3 - s.available) + " s" : !s.auto ? t("Manual|\u624B\u52A8|\u624B\u52D5") : s.conflict ? t("Conflict|\u8BC1\u636E\u51B2\u7A81|\u4E0D\u4E00\u81F4") : !s.stable ? t("Analyzing|\u5206\u6790\u4E2D|\u89E3\u6790\u4E2D") : s.ms < 0 ? t("Behind|\u89E3\u8BF4\u843D\u540E|\u9045\u5EF6") : Math.abs(s.target - s.applied) > 1 ? t("Correcting|\u6821\u6B63\u4E2D|\u8ABF\u6574\u4E2D") : t("Locked|\u5DF2\u9501\u5B9A|\u540C\u671F\u4E2D");
      q("p").textContent = t("Buffer|\u7F13\u51B2|\u30D0\u30C3\u30D5\u30A1") + " " + s.available.toFixed(1) + " / 180 s \xB7 " + t("Target|\u76EE\u6807|\u76EE\u6A19") + " " + Math.round(s.target) + " ms";
      q("meter").value = s.peak ?? 0;
      q("small").textContent = "RMS " + (20 * Math.log10(s.rms || 0)).toFixed(1) + " dBFS \xB7 " + Math.round(s.volume * 100) + "%";
      if (!reference) {
        const trim = q("[data-key=trim]");
        trim.min = s.auto ? "-180000" : "0";
        q("span").textContent = t(
          s.auto ? "Trim|\u5FAE\u8C03|\u5FAE\u8ABF\u6574" : "Delay|\u5EF6\u8FDF|\u9045\u5EF6"
        );
        q("[data-key=seek]").hidden = !(s.stable && s.ms < 0);
        q("aside").textContent = (d.mode === "video" ? "" : s.audio?.background === false ? t("No steady background \xB7 |\u672A\u68C0\u6D4B\u5230\u6301\u7EED\u80CC\u666F \xB7 |\u74B0\u5883\u97F3\u4E0D\u8DB3 \xB7 ") : s.audio?.method === "side" ? t("Center removed \xB7 |\u5DF2\u6D88\u9664\u5C45\u4E2D\u58F0 \xB7 |\u4E2D\u592E\u97F3\u9664\u53BB \xB7 ") : t("Background mask \xB7 |\u80CC\u666F\u58F0\u7B5B\u9009 \xB7 |\u74B0\u5883\u97F3\u62BD\u51FA \xB7 ")) + t("Estimate|\u4F30\u7B97|\u63A8\u5B9A") + " " + (s.ms?.toFixed(1) ?? "\u2014") + " ms \xB7 " + t("Score \u2260 probability|\u8BC4\u5206\u975E\u6982\u7387|\u78BA\u7387\u3067\u306F\u306A\u3044") + " " + ((s.audio ?? s.video)?.score.toFixed(2) ?? "\u2014") + (d.mode !== "audio" && !s.motion ? t(" \xB7 No motion| \xB7 \u65E0\u6709\u6548\u753B\u9762\u53D8\u5316| \xB7 \u52D5\u304D\u306A\u3057") : "") + (s.stable && s.ms < 0 ? t(
          " \xB7 If DVR fails, pause the picture manually.| \xB7 \u65E0\u6CD5\u56DE\u9000\u65F6\u8BF7\u624B\u52A8\u6682\u505C\u753B\u9762\u3002| \xB7 \u624B\u52D5\u3067\u6620\u50CF\u3092\u4E00\u6642\u505C\u6B62\u3002"
        ) : "");
      }
      card.querySelectorAll("input").forEach((x) => {
        if (document.activeElement !== x) x.value = s[x.dataset.key];
      });
      for (const k of ["mute", "solo", "mono", "normalize", "auto"])
        q("[data-key=" + k + "]")?.setAttribute("aria-pressed", String(!!s[k]));
      if (wide) {
        const charts = card.querySelectorAll("canvas");
        chart(charts[0], [s.wave ?? []]);
        if (charts[1])
          chart(
            charts[1],
            [0, 1].map((j) => s.history.map((x) => x[j]))
          );
      }
    }
    if (wide) {
      el("mix").hidden = !d.ref;
      if (d.ref) {
        chart(el("fft"), [d.spectrum]);
        el("output").textContent = "FFT \xB7 0\u201324 kHz   /   Peak " + (20 * Math.log10(d.outPeak)).toFixed(1) + " dBFS";
      }
      report = {
        ringMiB: d.sources.length * 181 * 48e3 * 8 / 1048576,
        outPeak: d.outPeak,
        context: d.state,
        Hz: d.rate,
        outputSeconds: d.latency,
        workerMs: d.cost,
        busy: d.busy,
        events: d.events,
        channels: d.sources.map(
          (s) => Object.fromEntries(
            "sampleRate channelCount t gaps available applied target audio video drift motion".split(" ").map((k) => [k, s[k]])
          )
        )
      };
      el("diag").textContent = JSON.stringify(report, null, 2);
    }
  }
  async function call(cmd, extra = {}) {
    try {
      const data = await chrome.runtime.sendMessage({
        to: "host",
        cmd,
        ...extra
      });
      if (data?.error || !data) throw Error(data?.error ?? "No response");
      render(data);
    } catch (e) {
      el("error").textContent = String(e);
    }
  }
  main.onclick = (e) => {
    const x = e.target;
    if (x.tagName !== "BUTTON") return;
    const k = x.dataset.key, id = Number(x.closest("article")?.dataset.id);
    el("error").textContent = "";
    if (k === "forget") {
      localStorage.removeItem("mix");
      el("error").textContent = t("Cleared|\u5DF2\u6E05\u9664|\u524A\u9664\u3057\u307E\u3057\u305F");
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
          mute
        }))
      );
      el("error").textContent = t("Saved locally|\u5DF2\u672C\u5730\u4FDD\u5B58|\u4FDD\u5B58\u3057\u307E\u3057\u305F");
      return;
    }
    if (k === "load") {
      if (!localStorage.mix) {
        el("error").textContent = t("No saved mix|\u5C1A\u672A\u4FDD\u5B58|\u672A\u4FDD\u5B58");
        return;
      }
      void call("preset", { values: JSON.parse(localStorage.mix) });
      return;
    }
    if (k === "sink") {
      navigator.mediaDevices.selectAudioOutput().then((x2) => call("sink", { value: x2.deviceId })).catch((e2) => el("error").textContent = String(e2));
      return;
    }
    if (k === "console")
      return void chrome.tabs.create({ url: "index.html#console" });
    if (k === "export") {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(report)]));
      a.download = "CastPhase.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1e3);
      return;
    }
    if (["mute", "solo", "mono", "normalize", "auto"].includes(k))
      void call("set", {
        id,
        key: k,
        value: x.getAttribute("aria-pressed") !== "true"
      });
    else void call(k, { id, visual: localStorage.visual === "true" });
  };
  main.onchange = (e) => {
    const x = e.target;
    if (x.id === "language" || x.id === "theme") {
      localStorage[x.id === "language" ? "lang" : "theme"] = x.value;
      location.reload();
    } else if (x.id === "visual") localStorage.visual = x.checked;
    else if (x.id) void call(x.id, { value: x.value });
    else
      void call("set", {
        id: Number(x.closest("article").dataset.id),
        key: x.dataset.key,
        value: x.valueAsNumber
      });
  };
  void call("get");
  setInterval(() => void call("get"), 350);
})();
