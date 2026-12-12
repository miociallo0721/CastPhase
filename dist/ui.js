"use strict";
(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/alignment.ts
  function parseTime(text, current) {
    const match = /^([+-]?)(\d+(?:[.,]\d+)?|[.,]\d+)\s*(ms|s)?$/i.exec(
      text.trim()
    );
    if (!match) return null;
    const n = Number(match[2].replace(",", ".")) * (match[3]?.toLowerCase() === "ms" ? 1 : 1e3);
    const value = match[1] ? current + (match[1] === "-" ? -n : n) : n;
    return value < 0 || value > 18e4 ? null : Math.round(value);
  }
  function mountAlignment(card, t, commit) {
    const root = card.querySelector(".align");
    const name = t("Delay in seconds|\u5EF6\u8FDF\u79D2\u6570|\u9045\u5EF6\u79D2\u6570");
    root.innerHTML = `<div class="adjust"><button data-step="-100" aria-label="-100 ms">\u2212</button><label><input data-key="trim" type="text" aria-label="${name}" autocomplete="off" spellcheck="false"> s</label><button data-step="100" aria-label="+100 ms">+</button></div>
 <div class="ruler" role="slider" tabindex="0" aria-label="${name}" aria-valuemin="0" aria-valuemax="180" aria-keyshortcuts="ArrowLeft ArrowRight Home"><i></i></div>
 <div class="scale"><small>${t("Earlier|\u63D0\u524D\u89E3\u8BF4|\u65E9\u3081\u308B")}</small><button data-step="reset"></button><small>${t("Later|\u5EF6\u8FDF\u89E3\u8BF4|\u9045\u3089\u305B\u308B")}</small></div>`;
    const field = root.querySelector("input"), ruler = root.querySelector(".ruler"), reset = root.querySelector("button[data-step=reset]");
    let data, preview, start = 0, origin = 0;
    const base = () => data.auto ? data.base : 0;
    const limit = (ms) => Math.max(0, Math.min(18e4, ms));
    function paint(ms) {
      const seconds = (ms / 1e3).toFixed(3);
      if (document.activeElement !== field) field.value = seconds;
      ruler.setAttribute("aria-valuenow", seconds);
      ruler.setAttribute("aria-valuetext", seconds + " s");
      const delta = Math.round(ms - base());
      ruler.style.setProperty("--shift", -delta * 0.4 % 40 + "px");
      reset.textContent = (data.auto ? t("Trim|\u5FAE\u8C03|\u5FAE\u8ABF\u6574") : t("Delay|\u5EF6\u8FDF|\u9045\u5EF6")) + " " + (delta > 0 ? "+" : "") + delta + " ms";
      reset.title = t("Reset adjustment|\u91CD\u7F6E\u8C03\u6574|\u8ABF\u6574\u3092\u30EA\u30BB\u30C3\u30C8");
      reset.setAttribute("aria-label", reset.title + " \xB7 " + reset.textContent);
      root.querySelector('[data-step="-100"]').disabled = ms <= 0;
      root.querySelector('[data-step="100"]').disabled = ms >= 18e4;
    }
    function apply(ms) {
      preview = void 0;
      const target = limit(ms);
      paint(target);
      commit(Math.round(target - base()));
    }
    root.onclick = (e) => {
      e.stopPropagation();
      const step = e.target.dataset.step;
      if (step) apply(step === "reset" ? base() : data.target + Number(step));
    };
    field.onfocus = () => field.select();
    field.onkeydown = (e) => {
      if (e.key === "Escape") {
        field.value = (data.target / 1e3).toFixed(3);
        field.setCustomValidity("");
        field.blur();
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (field.reportValidity()) field.blur();
      }
    };
    field.oninput = () => field.setCustomValidity(
      parseTime(field.value, data.target) === null ? t("Enter 0\u2013180 s|\u8BF7\u8F93\u5165 0\u2013180 \u79D2|0\u2013180 \u79D2\u3067\u5165\u529B") : ""
    );
    field.onchange = (e) => {
      e.stopPropagation();
      const value = parseTime(field.value, data.target);
      field.setCustomValidity("");
      if (value !== null) apply(value);
      field.value = ((value ?? data.target) / 1e3).toFixed(3);
    };
    ruler.onkeydown = (e) => {
      if (!["ArrowLeft", "ArrowRight", "Home"].includes(e.key)) return;
      e.preventDefault();
      apply(
        e.key === "Home" ? base() : data.target + (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 1 : 10)
      );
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
        origin + Math.round((e.clientX - start) / 4) * (e.shiftKey ? 1 : 10)
      );
      paint(preview);
    };
    ruler.onpointerup = () => {
      if (preview !== void 0 && preview !== origin) apply(preview);
      preview = void 0;
    };
    ruler.onpointercancel = () => {
      preview = void 0;
      paint(data.target);
    };
    ruler.ondblclick = () => apply(base());
    return (timing) => {
      data = timing;
      if (preview === void 0) paint(data.target);
    };
  }
  var init_alignment = __esm({
    "src/alignment.ts"() {
      "use strict";
    }
  });

  // src/charts.ts
  function chart(canvas, series) {
    plots.set(canvas, series);
    const g = canvas.getContext("2d");
    const css = getComputedStyle(canvas);
    const color = (token) => css.getPropertyValue("--" + token).trim();
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = devicePixelRatio;
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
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
      const x = Math.floor(w * step / 8) + 0.5;
      g.moveTo(x, 0);
      g.lineTo(x, h);
    }
    for (let i = 1; i < 4; i++) {
      const y = Math.floor(h * i / 4) + 0.5;
      g.moveTo(0, y);
      g.lineTo(w, y);
    }
    g.stroke();
    g.fillStyle = color("chart-axis");
    for (let i = 1; i < 8; i++) g.fillRect(Math.floor(w * i / 8), h - 4, 1, 4);
    series.forEach((values, j) => {
      const data = values.filter(
        (x) => x !== null && Number.isFinite(x)
      );
      if (!data.length) return;
      const history = series.length > 1;
      const stroke = canvas.id === "fft" ? "waveform-master" : history ? j ? "waveform-reference" : "waveform-commentary" : "source";
      g.strokeStyle = color(stroke);
      g.lineWidth = 1.65;
      g.setLineDash(
        history ? j ? [5, 4] : [] : color("pattern").split(" ").map(Number)
      );
      const low = Math.min(0, ...data), span = Math.max(1e-3, Math.max(0, ...data) - low);
      let draw = false;
      g.beginPath();
      values.forEach((v, i) => {
        if (v == null) {
          draw = false;
          return;
        }
        const x = 4 + i * (w - 8) / (values.length - 1 || 1), y = h - 8 - (v - low) / span * (h - 16);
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
  var plots;
  var init_charts = __esm({
    "src/charts.ts"() {
      "use strict";
      plots = /* @__PURE__ */ new WeakMap();
      window.addEventListener("palettechange", redraw);
      window.addEventListener("resize", redraw);
    }
  });

  // src/ui.ts
  var require_ui = __commonJS({
    "src/ui.ts"() {
      init_alignment();
      init_charts();
      var timelines = /* @__PURE__ */ new WeakMap();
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
      document.documentElement.lang = ["en", "zh", "ja"][lang];
      var collections = ["Signature", "Studio", "Future"].map(
        (name) => `<label class="choice"><input type="radio" name="collection" value="${name.toLowerCase()}"><span data-preview="${name.toLowerCase()}"><i></i>${name}</span></label>`
      ).join("");
      main.innerHTML = `<header><img src="32.png" alt=""><strong>CastPhase</strong><i></i>${wide ? "" : btn("console", "Console|\u63A7\u5236\u53F0|\u30B3\u30F3\u30BD\u30FC\u30EB")}${select("language", ["0", "1", "2"], ["EN", "\u4E2D\u6587", "\u65E5\u672C\u8A9E"], lang)}</header>
<div role="alert" id="error"></div><div id="guide"></div>
${wide ? "" : `<nav>${btn("add", "Connect this tab|\u8FDE\u63A5\u5F53\u524D\u9875|\u3053\u306E\u30BF\u30D6\u3092\u63A5\u7D9A", "primary")}<label><input id="visual" type="checkbox" ${localStorage.visual === "true" ? "checked" : ""}>${t("Include video|\u5305\u542B\u753B\u9762|\u6620\u50CF\u3082\u53D6\u5F97")}</label></nav>`}
<div id="controls"><nav>${select("mode", ["audio", "video", "hybrid"], ["Background|\u80CC\u666F\u58F0|\u74B0\u5883\u97F3", "Visual|\u753B\u9762|\u6620\u50CF", "Hybrid|\u6DF7\u5408\u5206\u6790|\u4E21\u65B9"], "audio")}
${select("route", ["mix", "replace", "monitor"], ["Mix|\u6DF7\u97F3|\u30DF\u30C3\u30AF\u30B9", "Commentary|\u4EC5\u89E3\u8BF4|\u89E3\u8AAC\u306E\u307F", "Reference|\u4EC5\u53C2\u8003|\u57FA\u6E96\u306E\u307F"], "mix")}${btn("reset", "Reacquire|\u91CD\u65B0\u5339\u914D|\u518D\u691C\u51FA")}<i></i>${btn("stop", "Stop all|\u5168\u90E8\u505C\u6B62|\u3059\u3079\u3066\u505C\u6B62", "danger")}</nav></div>
<div id="tracks"></div>
${wide ? `<section id="mix"><div class="row"><b>${t("MASTER OUTPUT|\u603B\u8F93\u51FA|\u30DE\u30B9\u30BF\u30FC")}</b><i></i>${btn("save", "Save site mix|\u4FDD\u5B58\u7AD9\u70B9\u6DF7\u97F3|\u30B5\u30A4\u30C8\u5225\u4FDD\u5B58")}${btn("forget", "Forget|\u6E05\u9664|\u524A\u9664")}${btn("load", "Recall|\u8F7D\u5165|\u8AAD\u8FBC")}${"selectAudioOutput" in navigator.mediaDevices ? btn("sink", "Output device|\u8F93\u51FA\u8BBE\u5907|\u51FA\u529B\u5148") : ""}</div><canvas aria-label="FFT" id="fft" width="600" height="120"></canvas><small id="output"></small></section><details><summary>${t("Diagnostics & events|\u8BCA\u65AD\u548C\u4E8B\u4EF6|\u8A3A\u65AD\u3068\u30A4\u30D9\u30F3\u30C8")}</summary><pre id="diag"></pre>${btn("export", "Export JSON|\u5BFC\u51FA JSON|JSON \u4FDD\u5B58")}</details>` : ""}
<footer><label>${t("Appearance|\u5916\u89C2|\u5916\u89B3")} ${select("theme", ["system", "dark", "light"], ["System|\u8DDF\u968F\u7CFB\u7EDF|\u81EA\u52D5", "Dark|\u6DF1\u8272|\u30C0\u30FC\u30AF", "Light|\u6D45\u8272|\u30E9\u30A4\u30C8"], "system")}</label><i></i><span id="status"></span>
<fieldset><legend>${t("Color collection|\u914D\u8272\u4E3B\u9898|\u30AB\u30E9\u30FC")}</legend>${collections}</fieldset></footer>`;
      var sources = [];
      var previous = "?";
      var report = {};
      function render(d) {
        if (sources.length > d.sources.length) {
          el("error").removeAttribute("data-note");
          el("error").textContent = t(
            "Source disconnected|\u5A92\u4F53\u6E90\u5DF2\u65AD\u5F00|\u63A5\u7D9A\u304C\u89E3\u9664\u3055\u308C\u307E\u3057\u305F"
          );
        }
        sources = d.sources;
        const key = d.ref + ":" + d.sources.map((s) => s.id).join();
        const changed = previous !== key;
        previous = key;
        el("controls").hidden = !d.ref;
        el("route").disabled = sources.length < 2;
        const add = main.querySelector("[data-key=add]");
        if (add && !add.disabled) {
          add.textContent = t(
            !d.ref ? "Use this picture|\u4F7F\u7528\u8FD9\u4E2A\u753B\u9762|\u6620\u50CF\u306B\u8A2D\u5B9A" : sources.length === 1 ? "Use this commentary|\u4F7F\u7528\u8FD9\u4E2A\u89E3\u8BF4|\u89E3\u8AAC\u306B\u8A2D\u5B9A" : "Add source|\u6DFB\u52A0\u6765\u6E90|\u8FFD\u52A0"
          );
          add.classList.toggle("primary", sources.length < 2);
        }
        main.classList.toggle("paired", sources.length > 1);
        el("status").textContent = d.ref ? d.state + " \xB7 " + d.rate + " Hz" : t("Idle \xB7 local only|\u7A7A\u95F2 \xB7 \u4EC5\u672C\u5730|\u5F85\u6A5F\u4E2D \xB7 \u30ED\u30FC\u30AB\u30EB");
        if (changed) {
          el("guide").innerHTML = d.sources.length >= 2 ? "" : "<section><b>" + (d.ref ? "02 / 03" : "01 / 03") + "</b><h2>" + t(
            d.ref ? "Add commentary|\u6DFB\u52A0\u89E3\u8BF4|\u89E3\u8AAC\u3092\u8FFD\u52A0" : "Choose your picture|\u9009\u62E9\u53C2\u8003\u753B\u9762|\u57FA\u6E96\u6620\u50CF\u3092\u9078\u629E"
          ) + "</h2>" + t(
            d.ref ? "Open CastPhase in the commentary tab. Keep both players unmuted.|\u5728\u89E3\u8BF4\u9875\u6253\u5F00 CastPhase\uFF0C\u4E24\u4E2A\u64AD\u653E\u5668\u90FD\u4FDD\u6301\u6709\u58F0\u3002|\u89E3\u8AAC\u306E\u30BF\u30D6\u3067\u958B\u304D\u3001\u4E21\u65B9\u306E\u97F3\u58F0\u3092\u30AA\u30F3\u306B\u3057\u3066\u304F\u3060\u3055\u3044\u3002" : "Play the video with sound. Open CastPhase there with Alt+Shift+U.|\u64AD\u653E\u5E26\u58F0\u97F3\u7684\u89C6\u9891\uFF0C\u5728\u8BE5\u9875\u6309 Alt+Shift+U\u3002|\u52D5\u753B\u3092\u97F3\u58F0\u4ED8\u304D\u3067\u518D\u751F\u3057\u3001Alt+Shift+U \u3067\u958B\u304D\u307E\u3059\u3002"
          ) + "</section>";
          el("tracks").replaceChildren();
        }
        for (const k of ["mode", "route"])
          if (d[k]) el(k).value = d[k];
        let auxIndex = 0;
        for (const s of d.sources) {
          const reference = s.id === d.ref;
          if (changed) {
            const card2 = document.createElement("article");
            card2.id = "c" + s.id;
            card2.dataset.id = s.id;
            const index = reference ? 0 : ++auxIndex;
            const ink = reference ? "waveform-reference" : index === 1 ? "waveform-commentary" : "aux-" + (1 + (index - 2) % 5);
            card2.style.setProperty("--source", "var(--" + ink + ")");
            card2.style.setProperty(
              "--source-label",
              reference ? "var(--secondary-text)" : index === 1 ? "var(--accent-text)" : "var(--source)"
            );
            card2.style.setProperty(
              "--pattern",
              index < 2 ? "0 0" : ["7 2", "3 2", "8 2 2 2"][(index - 2) % 3]
            );
            card2.dataset.role = reference ? "reference" : "commentary";
            card2.innerHTML = `<div class="row"><b>${reference ? t("REFERENCE|\u53C2\u8003\u753B\u9762|\u57FA\u6E96") : t("COMMENTARY|\u8F85\u52A9\u89E3\u8BF4|\u89E3\u8AAC") + " " + String(index).padStart(2, "0")}</b><i></i>${reference ? "" : btn("ref", sources.length === 2 ? "Swap|\u4EA4\u6362|\u5165\u308C\u66FF\u3048" : "Set reference|\u8BBE\u4E3A\u53C2\u8003|\u57FA\u6E96\u306B\u3059\u308B")}${btn("remove", "Release|\u65AD\u5F00|\u89E3\u9664")}</div><h2></h2>
 <div class="row"><output></output><i></i><strong></strong></div><p></p>
 <meter aria-label="Peak" max="1"></meter><small></small><em></em>
 <div class="row"><label>${t("Gain|\u589E\u76CA|\u30B2\u30A4\u30F3")} <input type="range" data-key="volume" max="2" step=".01"></label>${btn("mute", "Mute|\u9759\u97F3|\u6D88\u97F3")}${btn("solo", "Solo|\u72EC\u542C|\u30BD\u30ED")}</div>
 ${reference ? "" : `<div class="row">${btn("auto", "Auto|\u81EA\u52A8|\u81EA\u52D5")}${wide ? '<label><span></span> <input type="number" min="-180000" max="180000" data-key="trim"> ms</label>' : '<div class="align"></div>'}${btn("seek", "Rewind reference|\u56DE\u9000\u53C2\u8003\u753B\u9762|\u57FA\u6E96\u3092\u623B\u3059")}</div><aside></aside>`}
 ${wide ? `<div class="row"><label>${t("Pan|\u58F0\u50CF|\u30D1\u30F3")} <input type="range" min="-1" max="1" step=".01" data-key="pan"></label>${btn("mono", "Mono|\u5355\u58F0\u9053|\u30E2\u30CE")}${btn("normalize", "Level RMS|\u5747\u8861\u54CD\u5EA6|\u97F3\u91CF\u88DC\u6B63")}${s.visual ? '<label>Crop % <input data-key="crop" type="number" min="0" max="40"></label>' : ""}</div>
 <canvas width="600" height="120"></canvas><small>${t("Input waveform|\u8F93\u5165\u6CE2\u5F62|\u5165\u529B\u6CE2\u5F62")}</small>
 ${reference ? "" : '<canvas width="600" height="120"></canvas><small class="legend">' + t("Offset|\u504F\u79FB|\u5DEE") + " <span>" + t("Score|\u8BC4\u5206|\u30B9\u30B3\u30A2") + "</span> \xB7 " + t("Independent scales|\u72EC\u7ACB\u7F29\u653E|\u500B\u5225\u30B9\u30B1\u30FC\u30EB") + "</small>"}` : ""}`;
            card2.querySelector("h2").textContent = s.title;
            el("tracks").append(card2);
            if (!reference && !wide)
              timelines.set(
                card2,
                mountAlignment(
                  card2,
                  t,
                  (value) => void call("set", { id: s.id, key: "trim", value })
                )
              );
          }
          const card = el("c" + s.id), q = (name) => card.querySelector(name);
          q("h2").textContent = s.title;
          q("output").textContent = s.applied.toFixed(1) + " ms";
          const status = q("strong");
          const setStatus = (tone, label) => {
            status.dataset.tone = tone;
            status.textContent = label;
          };
          if (d.state !== "running") setStatus("error", d.state);
          else if (reference) setStatus("reference", t("Reference|\u53C2\u8003|\u57FA\u6E96"));
          else if (s.target > s.available * 1e3)
            setStatus(
              "warning",
              t("Buffering|\u7F13\u51B2\u4E2D|\u84C4\u7A4D\u4E2D") + " " + Math.ceil(s.target / 1e3 - s.available) + " s"
            );
          else if (!s.auto) setStatus("neutral", t("Manual|\u624B\u52A8|\u624B\u52D5"));
          else if (s.conflict) setStatus("warning", t("Conflict|\u8BC1\u636E\u51B2\u7A81|\u4E0D\u4E00\u81F4"));
          else if (!s.stable) setStatus("analysis", t("Analyzing|\u5206\u6790\u4E2D|\u89E3\u6790\u4E2D"));
          else if (s.ms < 0) setStatus("warning", t("Behind|\u89E3\u8BF4\u843D\u540E|\u9045\u5EF6"));
          else if (Math.abs(s.target - s.applied) > 1)
            setStatus("warning", t("Correcting|\u6821\u6B63\u4E2D|\u8ABF\u6574\u4E2D"));
          else setStatus("success", t("Locked|\u5DF2\u9501\u5B9A|\u540C\u671F\u4E2D"));
          if (!wide && !reference && !s.stable && s.auto && !s.conflict && s.target <= s.available * 1e3 && d.state === "running")
            setStatus("analysis", t("Matching\u2026|\u5339\u914D\u4E2D\u2026|\u7167\u5408\u4E2D\u2026"));
          q("p").textContent = t("Buffer|\u7F13\u51B2|\u30D0\u30C3\u30D5\u30A1") + " " + s.available.toFixed(1) + " / 180 s \xB7 " + t("Target|\u76EE\u6807|\u76EE\u6A19") + " " + Math.round(s.target) + " ms";
          if (!wide && reference) q("output").textContent = t("Picture|\u753B\u9762|\u6620\u50CF");
          const meter = q("meter");
          meter.value = s.peak ?? 0;
          meter.dataset.level = s.peak >= 1 ? "clip" : s.peak >= 0.8 ? "warning" : "normal";
          q("em").textContent = s.peak >= 1 ? t("Clip|\u524A\u6CE2|\u30AF\u30EA\u30C3\u30D7") : s.peak >= 0.8 ? t("High|\u504F\u9AD8|\u9AD8\u30EC\u30D9\u30EB") : "";
          q("small").textContent = "RMS " + (20 * Math.log10(s.rms || 0)).toFixed(1) + " dBFS \xB7 " + Math.round(s.volume * 100) + "%";
          if (!reference) {
            if (!wide) timelines.get(card)?.(s);
            else {
              const trim = q("[data-key=trim]");
              trim.min = s.auto ? "-180000" : "0";
              q("label span").textContent = t(
                s.auto ? "Trim|\u5FAE\u8C03|\u5FAE\u8ABF\u6574" : "Delay|\u5EF6\u8FDF|\u9045\u5EF6"
              );
            }
            q("[data-key=seek]").textContent = t("Rewind picture|\u56DE\u9000\u753B\u9762|\u6620\u50CF\u3092\u623B\u3059") + " " + (Math.abs(s.ms ?? 0) / 1e3).toFixed(2) + " s";
            q("[data-key=seek]").hidden = !(s.stable && s.ms < 0);
            q("aside").textContent = (d.mode === "video" ? "" : s.audio?.background === false ? t("No steady background \xB7 |\u672A\u68C0\u6D4B\u5230\u6301\u7EED\u80CC\u666F \xB7 |\u74B0\u5883\u97F3\u4E0D\u8DB3 \xB7 ") : s.audio?.method === "side" ? t("Center removed \xB7 |\u5DF2\u6D88\u9664\u5C45\u4E2D\u58F0 \xB7 |\u4E2D\u592E\u97F3\u9664\u53BB \xB7 ") : t("Background mask \xB7 |\u80CC\u666F\u58F0\u7B5B\u9009 \xB7 |\u74B0\u5883\u97F3\u62BD\u51FA \xB7 ")) + t("Estimate|\u4F30\u7B97|\u63A8\u5B9A") + " " + (s.ms?.toFixed(1) ?? "\u2014") + " ms \xB7 " + t("Score \u2260 probability|\u8BC4\u5206\u975E\u6982\u7387|\u78BA\u7387\u3067\u306F\u306A\u3044") + " " + ((s.audio ?? s.video)?.score.toFixed(2) ?? "\u2014") + (d.mode !== "audio" && !s.motion ? t(" \xB7 No motion| \xB7 \u65E0\u6709\u6548\u753B\u9762\u53D8\u5316| \xB7 \u52D5\u304D\u306A\u3057") : "") + (s.stable && s.ms < 0 ? t(
              " \xB7 If DVR fails, pause the picture manually.| \xB7 \u65E0\u6CD5\u56DE\u9000\u65F6\u8BF7\u624B\u52A8\u6682\u505C\u753B\u9762\u3002| \xB7 \u624B\u52D5\u3067\u6620\u50CF\u3092\u4E00\u6642\u505C\u6B62\u3002"
            ) : "");
          }
          if (!wide && !reference)
            q("aside").textContent = s.stable && s.ms < 0 ? t(
              "No DVR? Pause the picture for the same duration.|\u4E0D\u652F\u6301\u56DE\u770B\u65F6\uFF0C\u8BF7\u6682\u505C\u753B\u9762\u76F8\u5E94\u65F6\u957F\u3002|\u5DFB\u304D\u623B\u305B\u306A\u3044\u5834\u5408\u306F\u540C\u3058\u6642\u9593\u3060\u3051\u6620\u50CF\u3092\u4E00\u6642\u505C\u6B62\u3002"
            ) : s.conflict ? t(
              "Audio and video disagree|\u58F0\u97F3\u548C\u753B\u9762\u4E0D\u4E00\u81F4|\u97F3\u58F0\u3068\u6620\u50CF\u304C\u4E00\u81F4\u3057\u307E\u305B\u3093"
            ) : s.auto && !s.stable ? t(
              d.mode === "video" ? "Looking for shared motion|\u5BFB\u627E\u5171\u540C\u753B\u9762|\u5171\u901A\u6620\u50CF\u3092\u691C\u51FA\u4E2D" : "Listening for shared background sound|\u8BC6\u522B\u5171\u540C\u80CC\u666F\u58F0|\u5171\u901A\u306E\u74B0\u5883\u97F3\u3092\u691C\u51FA\u4E2D"
            ) : s.auto ? t("Estimate|\u4F30\u7B97|\u63A8\u5B9A") + " " + (s.ms / 1e3).toFixed(3) + " s" : "";
          card.querySelectorAll("input").forEach((x) => {
            if (x.type !== "text" && document.activeElement !== x)
              x.value = s[x.dataset.key];
          });
          for (const k of ["mute", "solo", "mono", "normalize", "auto"])
            q("[data-key=" + k + "]")?.setAttribute("aria-pressed", String(!!s[k]));
          if (wide) {
            const charts = card.querySelectorAll("canvas");
            charts.forEach(
              (c) => c.setAttribute("aria-label", c.nextElementSibling.textContent)
            );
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
          if (cmd === "add" && data.sources.length === 2 && data.route === "mix") {
            render(data);
            await call("route", { value: "replace" });
            return;
          }
          if (data.sources.length === 1 && data.route === "replace" && cmd !== "route") {
            await call("route", { value: "mix" });
            return;
          }
          if (cmd === "stop" || cmd === "remove") sources = [];
          render(data);
        } catch (e) {
          el("error").removeAttribute("data-note");
          const reason = String(e).replace(/^(Error: )+/, "");
          el("error").textContent = reason === "Open CastPhase on a media tab" ? t(
            "Open CastPhase on the tab playing your media.|\u8BF7\u5728\u6B63\u5728\u64AD\u653E\u5A92\u4F53\u7684\u6807\u7B7E\u9875\u6253\u5F00 CastPhase\u3002|\u518D\u751F\u4E2D\u306E\u30BF\u30D6\u3067 CastPhase \u3092\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002"
          ) : reason;
        }
      }
      main.onclick = (e) => {
        const x = e.target;
        if (x.tagName !== "BUTTON") return;
        const k = x.dataset.key, id = Number(x.closest("article")?.dataset.id);
        el("error").textContent = "";
        el("error").removeAttribute("data-note");
        if (k === "add") {
          const button = x;
          button.disabled = true;
          button.textContent = t("Connecting\u2026|\u8FDE\u63A5\u4E2D\u2026|\u63A5\u7D9A\u4E2D\u2026");
          void call("add", { visual: localStorage.visual === "true" }).finally(() => {
            button.disabled = false;
            void call("get");
          });
          return;
        }
        if (k === "forget") {
          localStorage.removeItem("mix");
          el("error").dataset.note = "true";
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
          el("error").dataset.note = "true";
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
        if (x.type === "text") return;
        if (x.id === "theme" || x.name === "collection") return;
        if (x.id === "language") {
          localStorage.lang = x.value;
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
    }
  });
  require_ui();
})();
