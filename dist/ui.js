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

  // src/health.ts
  var labels;
  var init_health = __esm({
    "src/health.ts"() {
      "use strict";
      labels = {
        idle: ["neutral", "Idle|\u7A7A\u95F2|\u5F85\u6A5F"],
        pairing: ["analysis", "Pairing|\u7B49\u5F85\u914D\u5BF9|\u63A5\u7D9A\u5F85\u3061"],
        reference: ["reference", "Reference|\u53C2\u8003|\u57FA\u6E96"],
        acquiring: ["analysis", "Matching\u2026|\u5339\u914D\u4E2D\u2026|\u7167\u5408\u4E2D\u2026"],
        buffering: ["warning", "Buffering|\u7F13\u51B2\u4E2D|\u84C4\u7A4D\u4E2D"],
        locked: ["success", "Locked|\u5DF2\u9501\u5B9A|\u540C\u671F\u4E2D"],
        grace: [
          "neutral",
          "Recent lock \xB7 rechecking|\u4E0A\u6B21\u5DF2\u540C\u6B65 \xB7 \u590D\u6838\u4E2D|\u76F4\u524D\u306E\u540C\u671F\u3092\u518D\u78BA\u8A8D\u4E2D"
        ],
        holding: ["warning", "Holding delay|\u4FDD\u6301\u4E0A\u6B21\u5EF6\u8FDF|\u9045\u5EF6\u7DAD\u6301"],
        correcting: ["warning", "Correcting|\u6821\u6B63\u4E2D|\u8ABF\u6574\u4E2D"],
        verifying: ["analysis", "Verifying|\u590D\u6838\u4E2D|\u78BA\u8A8D\u4E2D"],
        manual: ["neutral", "Manual|\u624B\u52A8|\u624B\u52D5"],
        interrupted: ["error", "Interrupted|\u4FE1\u53F7\u4E2D\u65AD|\u4E2D\u65AD"],
        conflict: ["warning", "Conflict|\u8BC1\u636E\u51B2\u7A81|\u4E0D\u4E00\u81F4"],
        attention: ["warning", "Check sources|\u8BF7\u68C0\u67E5\u6765\u6E90|\u5165\u529B\u3092\u78BA\u8A8D"]
      };
    }
  });

  // src/library.ts
  function read() {
    const data = JSON.parse(localStorage.mix || "{}");
    if (Array.isArray(data)) return { legacy: { values: data } };
    return data.version === 2 ? data.mixes : data;
  }
  function candidates(d, p) {
    return d.sources.filter(
      (s) => s.site && s.site === p.site && (p.ref == null || p.ref === (s.id === d.ref))
    );
  }
  function choices(d) {
    const entries = read(), preferred = entries[key(d)];
    return [.../* @__PURE__ */ new Set([preferred, ...Object.values(entries)])].filter(
      (m) => m?.values.some((p) => d.sources.some((s) => s.site && s.site === p.site))
    );
  }
  function mapped(d, m, ids) {
    const values = m.values.flatMap(
      (p, i) => ids[i] ? [{ ...p, instance: ids[i] }] : []
    );
    if (!values.length || new Set(values.map((p) => p.instance)).size !== values.length)
      return;
    const complete = values.length === m.values.length && values.length === d.sources.length;
    return {
      ...complete ? m : {},
      values,
      ref: d.ref,
      version: 2,
      instances: d.sources.map((s) => s.instance)
    };
  }
  function findMix(d) {
    for (const m of choices(d)) {
      if (m.values.length !== d.sources.length) continue;
      const matches = m.values.map((p) => candidates(d, p));
      if (matches.some((x) => x.length !== 1)) continue;
      const ids = matches.map((x) => x[0].instance);
      if (new Set(m.values.map((p) => p.site)).size !== m.values.length && JSON.stringify(remembered.get(key(d))) !== JSON.stringify(ids))
        continue;
      const result = mapped(d, m, ids);
      if (result) return result;
    }
  }
  function recall(d, t, apply) {
    const safe = findMix(d);
    if (safe) {
      apply(safe);
      return true;
    }
    const mixes = choices(d);
    if (!mixes.length) return false;
    const dialog = document.createElement("dialog"), title = document.createElement("h3"), picker = document.createElement("select"), rows = document.createElement("div"), ok = document.createElement("button"), cancel = document.createElement("button");
    title.textContent = t(
      "Assign saved tracks|\u5206\u914D\u5DF2\u4FDD\u5B58\u7684\u97F3\u8F68|\u4FDD\u5B58\u30C8\u30E9\u30C3\u30AF\u3092\u5272\u308A\u5F53\u3066"
    );
    picker.setAttribute("aria-label", title.textContent);
    dialog.setAttribute("aria-label", title.textContent);
    mixes.forEach(
      (m, i) => picker.add(
        new Option(
          i + 1 + " \xB7 " + m.values.map((p) => p.site).join(" / "),
          String(i)
        )
      )
    );
    ok.textContent = t("Apply|\u5E94\u7528|\u9069\u7528");
    cancel.textContent = t("Cancel|\u53D6\u6D88|\u30AD\u30E3\u30F3\u30BB\u30EB");
    function fill() {
      rows.replaceChildren();
      const m = mixes[picker.selectedIndex];
      const inputs = m.values.map((p, i) => {
        const label = document.createElement("label"), select = document.createElement("select");
        label.textContent = i + 1 + " \xB7 " + p.site + " \xB7 " + (p.ref ? t("Picture|\u753B\u9762|\u6620\u50CF") : t("Audio|\u97F3\u8F68|\u97F3\u58F0")) + " \xB7 " + Math.round((p.volume ?? 1) * 100) + "% \xB7 Pan " + (p.pan ?? 0) + " ";
        select.add(new Option(t("Skip|\u8DF3\u8FC7|\u30B9\u30AD\u30C3\u30D7"), ""));
        for (const s of d.sources)
          if (s.site === p.site)
            select.add(
              new Option(
                (s.id === d.ref ? t("Picture|\u753B\u9762|\u6620\u50CF") : t("Audio|\u97F3\u8F68|\u97F3\u58F0")) + " \xB7 " + (s.title || s.site) + " #" + s.id,
                s.instance
              )
            );
        label.append(select);
        rows.append(label, document.createElement("br"));
        return select;
      });
      const selection = () => mapped(
        d,
        m,
        inputs.map((x) => x.value)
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
  function saveMix(d) {
    if (!d.sources.length || !d.sources.every((s) => s.site))
      return false;
    const values = d.sources.map((s) => ({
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
          "normalize"
        ].map((k) => [k, s[k]])
      ),
      ref: s.id === d.ref
    }));
    const mixes = read();
    remembered.set(
      key(d),
      d.sources.map((s) => s.instance)
    );
    mixes[key(d)] = {
      values,
      route: d.route,
      masterVolume: d.masterVolume,
      mode: d.mode,
      control: d.policy === "auto"
    };
    localStorage.mix = JSON.stringify({ version: 2, mixes });
    return true;
  }
  function devices(t, footer) {
    const box = document.createElement("details");
    box.id = "sourcesMenu";
    box.innerHTML = "<summary>" + t("Switch tabs|\u5207\u6362\u5230\u5176\u4ED6\u6807\u7B7E\u9875|\u30BF\u30D6\u3092\u5207\u308A\u66FF\u3048") + "</summary><p>" + t(
      "Switch tabs, then open CastPhase there to connect.|\u5207\u6362\u5230\u76EE\u6807\u6807\u7B7E\u9875\u540E\uFF0C\u6253\u5F00\u6269\u5C55\u6388\u6743\u8FDE\u63A5\u3002|\u79FB\u52D5\u5148\u3067\u62E1\u5F35\u3092\u958B\u3044\u3066\u63A5\u7D9A\u3057\u307E\u3059\u3002"
    ) + '</p><div></div><button type="button"></button>';
    footer.before(box);
    const button = box.querySelector("button"), list = box.querySelector("div");
    const ask = (cmd, id) => chrome.runtime.sendMessage({ to: "host", cmd, id });
    let state = { sources: [] }, timer = 0, previous = "";
    async function update() {
      const granted = await chrome.permissions.contains({
        permissions: ["tabs"]
      });
      button.textContent = t(
        granted ? "Hide titles & revoke access|\u9690\u85CF\u6807\u9898\u5E76\u64A4\u9500\u6743\u9650|\u6A29\u9650\u3092\u89E3\u9664" : "Show titles & icons \xB7 optional access|\u6388\u6743\u663E\u793A\u6807\u9898\u4E0E\u56FE\u6807\uFF08\u53EF\u9009\uFF09|\u30BF\u30A4\u30C8\u30EB\u8868\u793A\u3092\u8A31\u53EF"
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
        state.sources.map((s) => s.id)
      ]);
      if (hash === previous) return;
      previous = hash;
      list.replaceChildren();
      if (!tabs.length)
        list.textContent = t("No audible tabs|\u6682\u65F6\u6CA1\u6709\u53D1\u58F0\u7684\u6807\u7B7E\u9875|\u97F3\u58F0\u306A\u3057");
      for (const tab of tabs) {
        const row = document.createElement("button");
        if (tab.url) {
          const icon2 = document.createElement("img");
          icon2.src = chrome.runtime.getURL("_favicon/") + "?pageUrl=" + encodeURIComponent(tab.url) + "&size=16";
          icon2.alt = "";
          row.append(icon2);
        }
        const name = document.createElement("span");
        name.textContent = tab.title || t("Tab |\u6807\u7B7E\u9875 |\u30BF\u30D6 ") + tab.id;
        row.append(name);
        const role = document.createElement("small");
        role.textContent = t(
          tab.id === state.ref ? "Picture|\u753B\u9762|\u6620\u50CF" : state.sources.some((s) => s.id === tab.id) ? "Commentary|\u89E3\u8BF4|\u89E3\u8AAC" : tab.muted ? "Muted|\u9759\u97F3|\u6D88\u97F3" : "Playing|\u64AD\u653E\u4E2D|\u518D\u751F\u4E2D"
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
        timer = window.setInterval(update, 2e3);
      } else {
        list.replaceChildren();
        previous = "";
      }
    };
    return (d) => {
      state = d;
    };
  }
  var key, remembered;
  var init_library = __esm({
    "src/library.ts"() {
      "use strict";
      key = (d) => JSON.stringify(
        d.sources.map((s) => JSON.stringify([s.site, s.id === d.ref])).sort()
      );
      remembered = /* @__PURE__ */ new Map();
    }
  });

  // src/compact.ts
  function icon(path) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>';
  }
  function compact(t, call) {
    const header = document.querySelector("header"), add = document.querySelector("[data-key=add]").parentElement;
    const language = el("language");
    header.insertAdjacentHTML(
      "beforeend",
      `<button id="prefsButton" aria-expanded="false" aria-controls="prefs" aria-label="${t("Settings|\u8BBE\u7F6E|\u8A2D\u5B9A")}">${settings}</button>`
    );
    header.insertAdjacentHTML(
      "afterend",
      '<section hidden id="prefs"><div class="row"></div></section>'
    );
    el("prefs").firstElementChild.append(t("Language|\u8BED\u8A00|\u8A00\u8A9E"), language);
    el("prefs").append(document.querySelector("footer"));
    const main = document.querySelector("main");
    add.id = "connect";
    header.insertAdjacentHTML(
      "afterend",
      `<div id="subhead" hidden><button id="back" aria-label="${t("Back|\u8FD4\u56DE|\u623B\u308B")}">${icon("M15 5l-7 7 7 7")}</button><strong></strong></div>`
    );
    add.insertAdjacentHTML(
      "afterend",
      `<details id="optional"><summary>${t("Picture options|\u753B\u9762\u9009\u9879|\u6620\u50CF\u30AA\u30D7\u30B7\u30E7\u30F3")}</summary><label><input type="checkbox" id="control">${t("Allow rewind, pause and 0.95\u20131.05\xD7 this session|\u672C\u6B21\u5141\u8BB8\u56DE\u9000\u3001\u6682\u505C\u548C 0.95\u20131.05 \u500D\u901F|\u4ECA\u56DE\u306F\u5DFB\u304D\u623B\u3057\u30FB\u4E00\u6642\u505C\u6B62\u30FB0.95\u301C1.05\u500D\u901F\u3092\u8A31\u53EF")}</label><label><input type="checkbox" id="hd">${t("Capture for delayed viewing|\u6355\u83B7\u753B\u9762\u4F9B\u5EF6\u8FDF\u7A97\u53E3\u4F7F\u7528|\u9045\u5EF6\u8868\u793A\u7528\u306B\u6620\u50CF\u3092\u53D6\u5F97")}</label><label id="qualityLabel" hidden>${t("Capture limit|\u6355\u83B7\u4E0A\u9650|\u53D6\u5F97\u4E0A\u9650")} <select id="quality"><option value="source">${t("Source|\u539F\u753B\u9762|\u5143\u6620\u50CF")} \xB7 4K 60</option><option value="hd">1080p 60</option><option value="economy">720p 30</option></select></label></details>
 <div id="quick" hidden>
 <div class="row"><strong id="health" role="status"></strong><i></i><button id="expand" aria-controls="syncDetails" aria-expanded="false">${t("Sync details|\u540C\u6B65\u8BE6\u60C5|\u540C\u671F\u306E\u8A73\u7D30")}${icon("M9 6l6 6-6 6")}</button></div>
 <section id="pair"></section>
 <div id="routes">${["Commentary|\u4EC5\u89E3\u8BF4|\u89E3\u8AAC", "Mix|\u6DF7\u5408|\u30DF\u30C3\u30AF\u30B9", "Original|\u539F\u58F0|\u539F\u97F3"].map((s, i) => '<button data-route="' + ["replace", "mix", "monitor"][i] + '">' + t(s) + "</button>").join("")}</div>
 <label id="level">${speaker}<input type="range" id="master" min="0" max="100" aria-label="${t("Output volume|\u8F93\u51FA\u97F3\u91CF|\u51FA\u529B\u97F3\u91CF")}"><span id="percent"></span></label>
 <div id="actions"><button data-key="reset">${refresh}${t("Resync|\u91CD\u65B0\u540C\u6B65|\u518D\u540C\u671F")}</button><button class="danger" data-key="stop">${icon("M6 6h12v12H6z")}${t("Stop|\u505C\u6B62|\u505C\u6B62")}</button></div></div>
 <div id="syncDetails" hidden></div>`
    );
    const hd = el("hd");
    hd.oninput = () => el("qualityLabel").hidden = !hd.checked;
    el("quality").value = localStorage.quality || "source";
    const details = el("syncDetails");
    const choose = document.createElement("select");
    choose.setAttribute("aria-label", t("Commentary|\u89E3\u8BF4|\u89E3\u8AAC"));
    choose.onchange = (e) => {
      e.stopPropagation();
      selected = Number(choose.value);
      paint();
    };
    details.append(choose, el("controls"), el("tracks"));
    const pair = el("pair");
    const titles = {
      home: "",
      sync: t("Sync details|\u540C\u6B65\u8BE6\u60C5|\u540C\u671F\u306E\u8A73\u7D30"),
      source: t("Source|\u6765\u6E90\u7BA1\u7406|\u5165\u529B\u7BA1\u7406"),
      prefs: t("Settings|\u8BBE\u7F6E|\u8A2D\u5B9A")
    };
    let page = "home", selected = 0, anchor = null, scroll = 0;
    let model, key2 = "", active;
    void chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => {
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
      el("subhead").querySelector("strong").textContent = titles[page];
      el("prefs").hidden = page !== "prefs";
      el("prefsButton").setAttribute("aria-expanded", String(page === "prefs"));
      el("expand").setAttribute("aria-expanded", String(page === "sync"));
      el("guide").hidden = !home || paired;
      add.hidden = !home || sources.some((x) => x.id === active);
      el("optional").hidden = !home || !!ref;
      el("quick").hidden = !home || !ref;
      el("sourcesMenu").hidden = !home;
      if (!home) el("sourcesMenu").open = false;
      for (const child of el("quick").children)
        if (child !== pair) child.hidden = !paired;
      details.hidden = page !== "sync" && page !== "source";
      el("controls").hidden = page !== "sync";
      choose.hidden = page !== "sync" || sources.length < 3;
      for (const card of details.querySelectorAll("article"))
        card.hidden = Number(card.dataset.id) !== selected;
    }
    function open(next, id = 0) {
      if (!model) return;
      if (page === "home") {
        anchor = document.activeElement;
        scroll = window.scrollY;
      }
      page = next;
      selected = id;
      choose.value = String(id);
      paint();
      if (page === "home") {
        details.querySelectorAll("details").forEach((x) => x.open = false);
        const target = anchor?.isConnected && anchor.getClientRects().length ? anchor : el("prefsButton");
        target.focus({ preventScroll: true });
        window.scrollTo(0, scroll);
      } else {
        window.scrollTo(0, 0);
        el("back").focus({ preventScroll: true });
      }
    }
    el("back").onclick = () => open("home");
    el("prefsButton").onclick = () => open("prefs");
    el("expand").onclick = () => open("sync", model.sources.find((s) => s.id !== model.ref).id);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && page !== "home" && !e.defaultPrevented && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        open("home");
      }
    });
    function updatePair(d, aux) {
      model = d;
      const identity = d.ref + ":" + d.sources.map((s) => s.instance).join();
      if (key2 !== identity) {
        key2 = identity;
        pair.replaceChildren();
        choose.replaceChildren();
        if (page !== "home" && anchor?.dataset.id) anchor = null;
        const ref = d.sources.find((s) => s.id === d.ref);
        if (ref)
          for (const [i, s] of [ref, ...aux].entries()) {
            const row = document.createElement("button");
            row.className = "sourceRow";
            row.dataset.id = s.id;
            const role = i ? t("Commentary|\u89E3\u8BF4|\u89E3\u8AAC") + (aux.length > 1 ? " " + i : "") : t("Picture|\u753B\u9762|\u6620\u50CF");
            row.innerHTML = (i ? phones : screen) + "<span><small>" + role + "</small><b></b></span>" + icon("M9 6l6 6-6 6");
            row.onclick = () => open("source", s.id);
            pair.append(row);
            if (i) choose.add(new Option("", String(s.id)));
          }
        if (aux.length === 1) {
          const button = document.createElement("button");
          button.id = "swap";
          button.innerHTML = swap;
          button.setAttribute("aria-label", t("Swap sources|\u4EA4\u6362\u6765\u6E90|\u5165\u308C\u66FF\u3048"));
          button.onclick = () => void call("ref", { id: aux[0].id });
          pair.append(button);
        }
        if (page === "sync" && !aux.some((x) => x.id === selected) || page === "source" && !d.sources.some((x) => x.id === selected))
          open("home");
      }
      if (page === "sync" && choose.value !== String(selected))
        choose.value = String(selected);
      for (const s of d.sources) {
        const title = s.title || s.site;
        const label = pair.querySelector('[data-id="' + s.id + '"] b');
        if (label.textContent !== title) label.textContent = title;
        const choice = choose.querySelector('option[value="' + s.id + '"]');
        if (choice && choice.textContent !== title) choice.textContent = title;
      }
      paint();
    }
    const slider = el("master");
    slider.oninput = () => {
      el("percent").textContent = slider.value + "%";
      void call("master", { value: slider.valueAsNumber / 100 });
    };
    const routes = el("routes").querySelectorAll("button");
    routes.forEach(
      (b) => b.onclick = () => void call("route", { value: b.dataset.route })
    );
    return (d) => {
      const aux = d.sources.filter((s) => s.id !== d.ref);
      updatePair(d, aux);
      if (d.ref) {
        el("qualityLabel").hidden = true;
        for (const id of ["control", "hd"])
          el(id).checked = false;
      }
      if (!aux.length) return;
      const [tone, label] = labels[d.sessionHealth];
      el("health").dataset.tone = tone;
      const msg = d.sessionHealth === "attention" && !d.viewer && aux.some((s) => s.confirmed && s.auto && s.ms < -80) ? t("Choose how to delay video|\u8BF7\u9009\u62E9\u753B\u9762\u5EF6\u8FDF\u65B9\u5F0F|\u6620\u50CF\u306E\u8ABF\u6574\u65B9\u6CD5\u3092\u9078\u629E") : tone === "success" ? "\u2713  " + t("In sync|\u5DF2\u540C\u6B65|\u540C\u671F\u6E08\u307F") : t(label);
      if (el("health").textContent !== msg) el("health").textContent = msg;
      routes.forEach(
        (b) => b.setAttribute("aria-pressed", String(b.dataset.route === d.route))
      );
      if (document.activeElement !== slider)
        slider.value = String(Math.round(100 * d.masterVolume));
      el("percent").textContent = slider.value + "%";
    };
  }
  function recovery(t, call) {
    el("guide").insertAdjacentHTML(
      "afterend",
      `<section hidden id="recovery"><strong role="status"></strong><aside></aside><div class="row"></div></section>`
    );
    const box = el("recovery");
    const mainRow = box.querySelector(".row");
    const more = document.createElement("details");
    more.className = "methods";
    more.innerHTML = "<summary>" + t("More options|\u5176\u4ED6\u65B9\u5F0F|\u305D\u306E\u4ED6\u306E\u65B9\u6CD5") + "</summary><div class='row'></div>";
    if (!document.body.classList.contains("wide")) box.append(more);
    const target = document.createElement("select");
    target.setAttribute("aria-label", t("Align picture to|\u753B\u9762\u5BF9\u9F50\u5230|\u540C\u671F\u5BFE\u8C61"));
    target.onchange = (e) => {
      e.stopPropagation();
      if (latest) render(latest);
    };
    mainRow.before(target);
    let latest;
    const labels2 = {
      auto: "Adjust player|\u8C03\u6574\u539F\u64AD\u653E\u5668|\u30D7\u30EC\u30FC\u30E4\u30FC\u3092\u8ABF\u6574",
      probe: "Check player|\u68C0\u6D4B\u64AD\u653E\u5668|\u78BA\u8A8D",
      pause: "Pause & resume|\u6682\u505C\u540E\u7EED\u64AD|\u4E00\u6642\u505C\u6B62\u30FB\u518D\u958B",
      slow: "Slow down|\u51CF\u901F|\u6E1B\u901F",
      viewer: "Buffer video|\u7F13\u5B58\u753B\u9762|\u6620\u50CF\u3092\u30D0\u30C3\u30D5\u30A1",
      endViewer: "Stop window|\u505C\u6B62\u5EF6\u8FDF\u7A97\u53E3|\u8868\u793A\u7D42\u4E86",
      control: "Auto this session|\u672C\u6B21\u81EA\u52A8\u8C03\u6574|\u4ECA\u56DE\u306F\u81EA\u52D5",
      cancel: "Stop adjustment|\u505C\u6B62\u8C03\u6574|\u8ABF\u6574\u3092\u505C\u6B62"
    };
    const buttons = Object.keys(labels2).map((k) => {
      const button = document.createElement("button");
      button.dataset.action = k;
      button.textContent = t(labels2[k]);
      if (k === "auto") button.className = "primary";
      const extra = more.isConnected && ["pause", "slow", "probe", "control"].includes(k);
      (extra ? more.lastElementChild : mainRow).append(button);
      return button;
    });
    return render;
    function render(d) {
      latest = d;
      const ref = d.sources.find((s) => s.id === d.ref);
      const aux = d.sources.filter((s) => s.id !== d.ref);
      const candidates2 = aux.filter(
        (s) => s.confirmed && s.ms < -80 && s.auto && !s.conflict
      );
      const multiple = aux.length > 1;
      const ids = candidates2.map((s) => s.instance).join();
      if (target.dataset.ids !== ids) {
        target.dataset.ids = ids;
        target.replaceChildren(
          new Option(t("Choose commentary|\u9009\u62E9\u8981\u5BF9\u9F50\u7684\u89E3\u8BF4|\u89E3\u8AAC\u3092\u9078\u629E"), "")
        );
        for (const s of candidates2)
          target.add(new Option(s.title || s.site, String(s.id)));
      }
      const late = multiple ? candidates2.find((x) => x.id === Number(target.value)) : candidates2[0];
      const c = d.correction ?? { phase: "idle" }, v = d.viewer;
      const busy = ["checking", "pause", "slow", "seek", "verify"].includes(
        c.phase
      );
      const enabled = d.policy === "auto";
      box.hidden = !ref || !(candidates2.length || busy || c.result === "verifying" || c.result === "partial" || c.result === "inconclusive" || c.result === "insufficient" || enabled || v || d.videoError || !["idle", "done", "ready"].includes(c.phase));
      if (box.hidden) return;
      target.hidden = !multiple || !candidates2.length || busy || !!v || c.result === "verifying";
      const show = /* @__PURE__ */ new Set();
      if (v) show.add("endViewer");
      else if (enabled || busy || c.phase !== "idle") show.add("cancel");
      else if (d.videoError) show.add("endViewer");
      if (late && !busy && !v && c.result !== "verifying") {
        show.add("auto");
        show.add("pause");
        show.add("probe");
        if (late.ms >= -1e3) show.add("slow");
        if (!enabled && aux.length === 1) show.add("control");
        if (!ref.hd || ref.signal === "visible") show.add("viewer");
      }
      more.hidden = !show.has("pause");
      if (more.hidden) more.open = false;
      for (const button of buttons) {
        const k = button.dataset.action;
        button.hidden = !show.has(k);
        if (k === "cancel" || k === "endViewer")
          button.textContent = t(
            (k === "cancel" ? busy || enabled : v) ? labels2[k] : "Dismiss|\u5173\u95ED\u63D0\u793A|\u9589\u3058\u308B"
          );
        button.onclick = () => void call(k === "cancel" ? "control" : k, {
          id: late?.id,
          value: k === "control"
        });
      }
      const tone = labels[d.sessionHealth]?.[0] ?? "neutral";
      box.querySelector("strong").dataset.tone = tone;
      const remaining = Math.ceil((c.until - Date.now()) / 1e3);
      box.querySelector("strong").textContent = v ? v.selecting ? t(
        "Select the picture tab in the new window|\u8BF7\u5728\u65B0\u7A97\u53E3\u9009\u62E9\u753B\u9762\u6807\u7B7E\u9875|\u65B0\u3057\u3044\u30A6\u30A3\u30F3\u30C9\u30A6\u3067\u6620\u50CF\u30BF\u30D6\u3092\u9078\u629E"
      ) : (v.playing ? t("Delayed window|\u5EF6\u8FDF\u7A97\u53E3|\u9045\u5EF6\u8868\u793A") : t("Video ready in|\u753B\u9762\u7F13\u5B58\u5269\u4F59|\u6620\u50CF\u6E96\u5099\u307E\u3067")) + " \xB7 " + ((v.playing ? v.measured : v.delay - v.queued) / 1e3).toFixed(2) + " s" : busy ? (c.recovery ? t("Recovering seek delay|\u8865\u507F\u56DE\u9000\u8017\u65F6|\u30B7\u30FC\u30AF\u9045\u5EF6\u3092\u88DC\u6B63\u4E2D") : t(phases[c.phase])) + (remaining > 0 ? " \xB7 " + remaining + " s" : "") : late ? t("Picture ahead|\u753B\u9762\u8D85\u524D|\u6620\u50CF\u304C\u5148\u884C") + " " + (-late.ms / 1e3).toFixed(2) + " s" + (aux.length > 1 ? " \xB7 " + late.title : "") : enabled ? t("Auto picture control on|\u753B\u9762\u81EA\u52A8\u8C03\u6574\u5DF2\u5F00\u542F|\u6620\u50CF\u306E\u81EA\u52D5\u8ABF\u6574\u30AA\u30F3") : t("Picture control|\u753B\u9762\u63A7\u5236|\u6620\u50CF\u306E\u8ABF\u6574");
      box.querySelector("aside").textContent = [
        !target.hidden ? t(
          "Moving the picture affects all tracks.|\u8C03\u6574\u753B\u9762\u5C06\u5F71\u54CD\u6240\u6709\u97F3\u8F68\u3002|\u6620\u50CF\u306E\u8ABF\u6574\u306F\u5168\u5165\u529B\u306B\u5F71\u97FF\u3057\u307E\u3059\u3002"
        ) : v?.playing && d.sessionHealth === "holding" ? t(
          "Playback continues. Waiting for shared sound or motion.|\u753B\u9762\u7EE7\u7EED\u64AD\u653E\uFF0C\u7B49\u5F85\u5171\u540C\u80CC\u666F\u58F0\u6216\u753B\u9762\u53D8\u5316\u3002|\u518D\u751F\u4E2D\u3002\u5171\u901A\u306E\u97F3\u58F0\u3084\u52D5\u304D\u3092\u5F85\u3063\u3066\u3044\u307E\u3059\u3002"
        ) : v?.playing && d.sessionHealth === "locked" ? t(
          "In sync in the delayed window|\u5EF6\u8FDF\u7A97\u53E3\u5DF2\u540C\u6B65|\u9045\u5EF6\u30A6\u30A3\u30F3\u30C9\u30A6\u3067\u540C\u671F\u6E08\u307F"
        ) : late && !busy && !v ? t(
          "Adjust the original player or watch buffered video in a separate window.|\u4F18\u5148\u8C03\u6574\u539F\u64AD\u653E\u5668\u3002\u65E0\u6CD5\u56DE\u9000\u65F6\uFF0C\u53EF\u5728\u72EC\u7ACB\u7A97\u53E3\u7F13\u5B58\u5E76\u89C2\u770B\u753B\u9762\u3002|\u5143\u306E\u30D7\u30EC\u30FC\u30E4\u30FC\u3092\u8ABF\u6574\u3059\u308B\u304B\u3001\u5225\u30A6\u30A3\u30F3\u30C9\u30A6\u3067\u9045\u5EF6\u6620\u50CF\u3092\u8996\u8074\u3067\u304D\u307E\u3059\u3002"
        ) : "",
        c.result === "partial" ? t(
          "Extra rewind compensated with audio|\u5DF2\u7528\u97F3\u9891\u5EF6\u8FDF\u8865\u507F\u989D\u5916\u56DE\u9000|\u97F3\u58F0\u9045\u5EF6\u3067\u88DC\u6B63\u6E08\u307F"
        ) : c.result === "inconclusive" ? t("Insufficient evidence|\u8BC1\u636E\u4E0D\u8DB3|\u8A3C\u62E0\u4E0D\u8DB3") : c.result === "insufficient" ? t("More delay needed|\u56DE\u9000\u4E0D\u8DB3|\u5DFB\u304D\u623B\u3057\u4E0D\u8DB3") : c.result === "aligned" ? "" : !busy && phases[c.phase] ? t(phases[c.phase]) : "",
        c.measurement === "over" && c.result === "verifying" ? t("Extra rewind|\u989D\u5916\u56DE\u9000|\u8D85\u904E") + " " + c.errorMs + " ms" : "",
        c.rewind != null ? "DVR " + c.rewind.toFixed(1) + " s" : "",
        c.encrypted ? "EME" : "",
        d.videoError === "source" ? t(
          "Picture not verified. Share the original picture tab or reconnect with picture capture.|\u65E0\u6CD5\u6838\u9A8C\u753B\u9762\u3002\u8BF7\u5171\u4EAB\u539F\u753B\u9762\u6807\u7B7E\u9875\uFF0C\u6216\u91CD\u8FDE\u65F6\u5F00\u542F\u753B\u9762\u6355\u83B7\u3002|\u5143\u306E\u6620\u50CF\u30BF\u30D6\u3092\u5171\u6709\u3059\u308B\u304B\u3001\u6620\u50CF\u53D6\u5F97\u3092\u6709\u52B9\u306B\u3057\u3066\u518D\u63A5\u7D9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
        ) : d.videoError === "cancelled" ? t(
          "Sharing cancelled or denied|\u5DF2\u53D6\u6D88\u6216\u672A\u6388\u6743\u5171\u4EAB|\u5171\u6709\u304C\u30AD\u30E3\u30F3\u30BB\u30EB\u307E\u305F\u306F\u62D2\u5426\u3055\u308C\u307E\u3057\u305F"
        ) : d.videoError === "tab-only" ? t(
          "Select a browser tab|\u53EA\u80FD\u5171\u4EAB\u6D4F\u89C8\u5668\u6807\u7B7E\u9875|\u30BF\u30D6\u3092\u9078\u629E\u3057\u3066\u304F\u3060\u3055\u3044"
        ) : ["memory", "overload", "stalled"].includes(d.videoError) ? t(
          "Playback limit reached. Reconnect at a lower resolution.|\u64AD\u653E\u53D7\u9650\uFF0C\u8BF7\u91CD\u65B0\u8FDE\u63A5\u5E76\u9009\u62E9\u8F83\u4F4E\u5206\u8FA8\u7387\u3002|\u4F4E\u3044\u89E3\u50CF\u5EA6\u3067\u518D\u63A5\u7D9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
        ) : d.videoError || ref.signal === "black" ? t(
          "Video unavailable or protected|\u753B\u9762\u4E0D\u53EF\u7528\u6216\u53D7\u4FDD\u62A4|\u6620\u50CF\u53D6\u5F97\u4E0D\u53EF"
        ) + (d.videoError ? " \xB7 " + d.videoError : "") : ""
      ].filter(Boolean).join(" \xB7 ");
    }
  }
  var el, settings, screen, phones, swap, refresh, speaker, phases;
  var init_compact = __esm({
    "src/compact.ts"() {
      "use strict";
      init_health();
      el = (id) => document.getElementById(id);
      settings = icon(
        "M4 7h9m4 0h3M4 17h3m4 0h9M17 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M11 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0"
      );
      screen = icon(
        "M5 4h14q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M8 21h8M12 17v4"
      );
      phones = icon(
        "M3 17v-5a9 9 0 0 1 18 0v5M3 13h4v7H5q-2 0-2-2zM21 13h-4v7h2q2 0 2-2z"
      );
      swap = icon("M4 9l4-4 4 4M8 5v14M12 15l4 4 4-4M16 19V5");
      refresh = icon("M20 10a8.2 8.2 0 1 0-1 7M20 5v5h-5");
      speaker = icon("M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12");
      phases = {
        timeout: "Player timed out|\u64AD\u653E\u5668\u54CD\u5E94\u8D85\u65F6|\u5FDC\u7B54\u306A\u3057",
        checking: "Checking player|\u68C0\u67E5\u64AD\u653E\u5668|\u78BA\u8A8D\u4E2D",
        ready: "Player available|\u53EF\u63A7\u5236\u64AD\u653E\u5668|\u64CD\u4F5C\u53EF\u80FD",
        pause: "Picture paused|\u753B\u9762\u5DF2\u6682\u505C|\u4E00\u6642\u505C\u6B62\u4E2D",
        slow: "Slowing picture|\u753B\u9762\u51CF\u901F\u4E2D|\u6E1B\u901F\u4E2D",
        seek: "Rewinding|\u6B63\u5728\u56DE\u9000|\u5DFB\u304D\u623B\u3057\u4E2D",
        verify: "Checking playback|\u68C0\u67E5\u64AD\u653E\u8FDB\u5EA6|\u518D\u751F\u3092\u78BA\u8A8D\u4E2D",
        done: "Remeasuring|\u91CD\u65B0\u5339\u914D\u4E2D|\u518D\u7167\u5408\u4E2D",
        caught: "Player returned to live|\u64AD\u653E\u5668\u8FFD\u56DE\u4E86\u76F4\u64AD|\u30E9\u30A4\u30D6\u306B\u5FA9\u5E30",
        interrupted: "Playback changed|\u64AD\u653E\u5DF2\u88AB\u6253\u65AD|\u518D\u751F\u304C\u5909\u5316\u3057\u307E\u3057\u305F",
        missing: "No active player found|\u672A\u627E\u5230\u53EF\u63A7\u7684\u64AD\u653E\u5668|\u518D\u751F\u5BFE\u8C61\u306A\u3057",
        ambiguous: "Multiple players|\u68C0\u6D4B\u5230\u591A\u4E2A\u64AD\u653E\u5668|\u8907\u6570\u306E\u30D7\u30EC\u30FC\u30E4\u30FC",
        permission: "Reopen on the picture tab|\u8BF7\u5728\u753B\u9762\u9875\u91CD\u65B0\u6253\u5F00\u6269\u5C55|\u6620\u50CF\u30BF\u30D6\u3067\u958B\u304D\u76F4\u3057\u3066\u304F\u3060\u3055\u3044",
        noDvr: "Outside rewind range|\u8D85\u51FA\u56DE\u770B\u8303\u56F4|\u7BC4\u56F2\u5916",
        noRate: "Slowdown unavailable|\u65E0\u6CD5\u51CF\u901F|\u6E1B\u901F\u4E0D\u53EF",
        resume: "Resume playback manually|\u8BF7\u624B\u52A8\u7EE7\u7EED\u64AD\u653E|\u624B\u52D5\u3067\u518D\u751F",
        busy: "Player busy|\u64AD\u653E\u5668\u5FD9|\u51E6\u7406\u4E2D",
        lost: "Player disconnected|\u64AD\u653E\u5668\u5DF2\u65AD\u5F00|\u5207\u65AD",
        unavailable: "Player unavailable|\u65E0\u6CD5\u63A7\u5236\u64AD\u653E\u5668|\u64CD\u4F5C\u4E0D\u53EF"
      };
    }
  });

  // src/timing.ts
  function edit(data, op) {
    const limit = (x) => Math.max(0, Math.min(18e4, x));
    if (op.kind === "toggle") {
      if (data.auto) data.autoTrim = data.trim;
      else data.manualDelay = data.trim;
      data.auto = !data.auto;
      data.trim = data.auto ? data.autoTrim ?? 0 : data.manualDelay ?? data.target;
    }
    const base = data.auto ? data.base : 0;
    if (op.kind === "reset") data.trim = 0;
    if (op.kind === "absolute" || op.kind === "delta")
      data.trim = Math.round(
        limit(op.value + (op.kind === "delta" ? data.target : 0)) - base
      );
    data.trim = Math.max(data.auto ? -18e4 : 0, Math.min(18e4, data.trim));
    data.target = limit(base + data.trim);
    return data;
  }
  var init_timing = __esm({
    "src/timing.ts"() {
      "use strict";
    }
  });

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
    let pending = 0;
    let latest;
    function apply(op) {
      preview = void 0;
      edit(data, op);
      paint(data.target);
      pending++;
      void commit(op).finally(() => {
        if (!--pending) {
          data = { ...latest };
          if (preview === void 0) paint(data.target);
        }
      });
    }
    const home = { kind: "reset", value: 0 };
    const stepBy = (value) => apply({ kind: "delta", value });
    root.onclick = (e) => {
      e.stopPropagation();
      const step = e.target.dataset.step;
      if (step === "reset") apply(home);
      else if (step) stepBy(Number(step));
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
      if (value !== null) {
        if (/^[+-]/.test(field.value.trim())) stepBy(value - data.target);
        else apply({ kind: "absolute", value });
      }
      field.value = ((value ?? data.target) / 1e3).toFixed(3);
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
        origin + Math.round((e.clientX - start) / 4) * (e.shiftKey ? 1 : 10)
      );
      paint(preview);
    };
    ruler.onpointerup = () => {
      if (preview !== void 0 && preview !== origin) stepBy(preview - origin);
      preview = void 0;
    };
    ruler.onpointercancel = () => {
      preview = void 0;
      paint(data.target);
    };
    ruler.ondblclick = () => apply(home);
    return (timing) => {
      latest = timing;
      if (pending) return;
      data = { ...timing };
      if (preview === void 0) paint(data.target);
    };
  }
  var init_alignment = __esm({
    "src/alignment.ts"() {
      "use strict";
      init_timing();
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
      init_health();
      init_library();
      init_compact();
      init_alignment();
      init_charts();
      var timelines = /* @__PURE__ */ new WeakMap();
      var wide = location.hash === "#console";
      var main = document.querySelector("main");
      document.body.classList.toggle("wide", wide);
      var lang = localStorage.lang ?? (navigator.language.startsWith("zh") ? "1" : navigator.language.startsWith("ja") ? "2" : "0");
      var t = (s) => s.split("|")[lang] ?? s.split("|")[0];
      var el2 = (id) => document.getElementById(id);
      var btn = (key2, label, cls = "") => '<button class="' + cls + '" data-key="' + key2 + '">' + t(label) + "</button>";
      var select = (id, values, labels2, value) => '<select aria-label="' + id + '" id="' + id + '">' + values.map(
        (v, i) => '<option value="' + v + '" ' + (v === value ? "selected" : "") + ">" + t(labels2[i]) + "</option>"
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
${wide ? `<section id="mix"><div class="row"><b>${t("MASTER OUTPUT|\u603B\u8F93\u51FA|\u30DE\u30B9\u30BF\u30FC")}</b><i></i>${btn("save", "Save site mix|\u4FDD\u5B58\u7AD9\u70B9\u6DF7\u97F3|\u30B5\u30A4\u30C8\u5225\u4FDD\u5B58")}${btn("forget", "Forget all|\u6E05\u9664\u5168\u90E8|\u5168\u524A\u9664")}${btn("load", "Recall|\u8F7D\u5165|\u8AAD\u8FBC")}${"selectAudioOutput" in navigator.mediaDevices ? btn("sink", "Output device|\u8F93\u51FA\u8BBE\u5907|\u51FA\u529B\u5148") : ""}</div><canvas aria-label="FFT" id="fft" width="600" height="120"></canvas><small id="output"></small></section><details><summary>${t("Diagnostics & events|\u8BCA\u65AD\u548C\u4E8B\u4EF6|\u8A3A\u65AD\u3068\u30A4\u30D9\u30F3\u30C8")}</summary><pre id="diag"></pre>${btn("export", "Export JSON|\u5BFC\u51FA JSON|JSON \u4FDD\u5B58")}</details>` : ""}
<footer><label>${t("Appearance|\u5916\u89C2|\u5916\u89B3")} ${select("theme", ["system", "dark", "light"], ["System|\u8DDF\u968F\u7CFB\u7EDF|\u81EA\u52D5", "Dark|\u6DF1\u8272|\u30C0\u30FC\u30AF", "Light|\u6D45\u8272|\u30E9\u30A4\u30C8"], "system")}</label><i></i><span id="status"></span>
<fieldset><legend>${t("Color collection|\u914D\u8272\u4E3B\u9898|\u30AB\u30E9\u30FC")}</legend>${collections}</fieldset></footer>`;
      var quick = wide ? null : compact(t, call);
      var recover = recovery(t, call);
      var browse = devices(
        t,
        wide ? document.querySelector("footer") : el2("syncDetails")
      );
      var current;
      el2("controls").insertAdjacentHTML(
        "beforeend",
        '<div class="row" id="verification">' + btn("check", "Check sync|\u68C0\u67E5\u540C\u6B65|\u540C\u671F\u3092\u78BA\u8A8D") + '<small role="status"></small></div>'
      );
      var prefs = wide ? document.querySelector("footer") : el2("prefs");
      prefs.insertAdjacentHTML(
        "beforeend",
        '<label><input type="checkbox" id="remember">' + t(
          "Recall saved mix on pairing|\u914D\u5BF9\u540E\u8F7D\u5165\u5DF2\u4FDD\u5B58\u6DF7\u97F3|\u63A5\u7D9A\u6642\u306B\u4FDD\u5B58\u6E08\u307F\u30DF\u30C3\u30AF\u30B9\u3092\u4F7F\u7528"
        ) + "</label>"
      );
      el2("remember").checked = localStorage.remember === "true";
      var sources = [];
      var previous = "?";
      var report = {};
      function render(d) {
        if (sources.length > d.sources.length) {
          el2("error").removeAttribute("data-note");
          el2("error").textContent = t(
            "Source disconnected. Reopen CastPhase on that tab.|\u6765\u6E90\u5DF2\u65AD\u5F00\uFF0C\u8BF7\u5728\u539F\u6807\u7B7E\u9875\u91CD\u65B0\u6388\u6743\u3002|\u5207\u65AD\u3055\u308C\u307E\u3057\u305F\u3002\u5143\u306E\u30BF\u30D6\u3067\u518D\u63A5\u7D9A\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
          );
        }
        current = d;
        browse(d);
        sources = d.sources;
        const checks = sources.filter((s) => s.id !== d.ref && s.check);
        el2("verification").hidden = sources.length < 2;
        const checking = checks.some((s) => s.check.pending);
        el2("verification").querySelector("button").disabled = checking || sources.some((s) => s.interrupted) || d.viewer && !d.viewer.playing || d.correction?.result === "verifying" || ["checking", "pause", "seek", "verify", "slow"].includes(
          d.correction?.phase
        );
        el2("verification").querySelector("small").textContent = checks.map(
          (s, i) => (checks.length > 1 ? i + 1 + " \xB7 " : "") + (s.check.pending ? t("Checking\u2026|\u590D\u6838\u4E2D\u2026|\u78BA\u8A8D\u4E2D") : s.check.residual == null ? t("Insufficient evidence|\u8BC1\u636E\u4E0D\u8DB3|\u8A3C\u62E0\u4E0D\u8DB3") : t("Last residual |\u4E0A\u6B21\u6B8B\u5DEE |\u524D\u56DE\u306E\u5DEE ") + Math.round(s.check.residual) + " ms")
        ).join(" / ");
        const key2 = d.ref + ":" + d.sources.map((s) => s.instance).join();
        const changed = previous !== key2;
        previous = key2;
        el2("controls").hidden = !d.ref;
        el2("route").disabled = sources.length < 2;
        const add = main.querySelector("[data-key=add]");
        if (add && !add.disabled) {
          add.textContent = t(
            !d.ref ? "Use this picture|\u4F7F\u7528\u8FD9\u4E2A\u753B\u9762|\u6620\u50CF\u306B\u8A2D\u5B9A" : sources.length === 1 ? "Use this commentary|\u4F7F\u7528\u8FD9\u4E2A\u89E3\u8BF4|\u89E3\u8AAC\u306B\u8A2D\u5B9A" : "Add this commentary|\u6DFB\u52A0\u5F53\u524D\u9875\u4E3A\u89E3\u8BF4|\u3053\u306E\u89E3\u8AAC\u3092\u8FFD\u52A0"
          );
          add.classList.toggle("primary", sources.length < 2);
        }
        main.classList.toggle("paired", sources.length > 1);
        el2("status").textContent = d.ref ? t(labels[d.sessionHealth][1]) + " \xB7 " + d.rate + " Hz" + (d.highLoad ? " \xB7 " + t("High load|\u9AD8\u8D1F\u8F7D|\u9AD8\u8CA0\u8377") : "") : t("Idle \xB7 local only|\u7A7A\u95F2 \xB7 \u4EC5\u672C\u5730|\u5F85\u6A5F\u4E2D \xB7 \u30ED\u30FC\u30AB\u30EB");
        if (changed) {
          el2("guide").innerHTML = d.sources.length >= 2 ? "" : "<section><b>" + (d.ref ? "02 / 02" : "01 / 02") + "</b><h2>" + t(
            d.ref ? "Add commentary|\u6DFB\u52A0\u89E3\u8BF4|\u89E3\u8AAC\u3092\u8FFD\u52A0" : "Choose your picture|\u9009\u62E9\u53C2\u8003\u753B\u9762|\u57FA\u6E96\u6620\u50CF\u3092\u9078\u629E"
          ) + "</h2>" + t(
            d.ref ? "Open CastPhase in the commentary tab. Keep both players unmuted.|\u5728\u89E3\u8BF4\u9875\u6253\u5F00 CastPhase\uFF0C\u4E24\u4E2A\u64AD\u653E\u5668\u90FD\u4FDD\u6301\u6709\u58F0\u3002|\u89E3\u8AAC\u306E\u30BF\u30D6\u3067\u958B\u304D\u3001\u4E21\u65B9\u306E\u97F3\u58F0\u3092\u30AA\u30F3\u306B\u3057\u3066\u304F\u3060\u3055\u3044\u3002" : "Play the video with sound. Open CastPhase there with Alt+Shift+U.|\u64AD\u653E\u5E26\u58F0\u97F3\u7684\u89C6\u9891\uFF0C\u5728\u8BE5\u9875\u6309 Alt+Shift+U\u3002|\u52D5\u753B\u3092\u97F3\u58F0\u4ED8\u304D\u3067\u518D\u751F\u3057\u3001Alt+Shift+U \u3067\u958B\u304D\u307E\u3059\u3002"
          ) + "</section>";
          el2("tracks").replaceChildren();
        }
        for (const k of ["mode", "route"])
          if (d[k]) el2(k).value = d[k];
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
 ${reference ? "" : `<details class="focusMix"><summary>${t("Voice focus \xB7 experimental|\u89E3\u8BF4\u589E\u5F3A \xB7 \u5B9E\u9A8C\u6027|\u97F3\u58F0\u5F37\u8ABF \xB7 \u8A66\u9A13\u7248")}</summary>
 <p>${t("Center speech band. Centered effects and mono sound can leak through.|\u63D0\u53D6\u5C45\u4E2D\u4EBA\u58F0\u9891\u6BB5\uFF0C\u5355\u58F0\u9053\u548C\u5C45\u4E2D\u97F3\u6548\u53EF\u80FD\u6DF7\u5165\u3002|\u4E2D\u592E\u97F3\u58F0\u5E2F\u57DF\u3002\u30E2\u30CE\u30E9\u30EB\u97F3\u3084\u52B9\u679C\u97F3\u3082\u542B\u307E\u308C\u307E\u3059\u3002")}</p>
 <div class="row"><label>${t("Voice|\u89E3\u8BF4\u4EBA\u58F0|\u97F3\u58F0")} <input type="range" data-key="voice" min="0" max="2" step=".01"></label><small class="voiceValue"></small></div>
 <div class="row"><label>${t("Background|\u89E3\u8BF4\u80CC\u666F|\u80CC\u666F\u97F3")} <input type="range" data-key="bed" min="0" max="1" step=".01"></label><small class="bedValue"></small></div></details>`}
 <canvas width="600" height="120"></canvas><small>${t("Input waveform|\u8F93\u5165\u6CE2\u5F62|\u5165\u529B\u6CE2\u5F62")}</small>
 ${reference ? "" : '<canvas width="600" height="120"></canvas><small class="legend">' + t("Offset|\u504F\u79FB|\u5DEE") + " <span>" + t("Score|\u8BC4\u5206|\u30B9\u30B3\u30A2") + "</span> \xB7 " + t("Independent scales|\u72EC\u7ACB\u7F29\u653E|\u500B\u5225\u30B9\u30B1\u30FC\u30EB") + "</small>"}` : ""}`;
            card2.querySelector("h2").textContent = s.title;
            el2("tracks").append(card2);
            if (!wide) {
              const gain = card2.querySelector("input[data-key=volume]").closest(".row");
              gain.classList.add("gain");
              const visit = document.createElement("button");
              visit.className = "visit";
              visit.textContent = t("Go to tab|\u524D\u5F80\u6807\u7B7E\u9875|\u30BF\u30D6\u3078\u79FB\u52D5");
              visit.onclick = async () => {
                const response = await chrome.runtime.sendMessage({
                  to: "host",
                  cmd: "visit",
                  id: s.id
                });
                if (response?.error)
                  el2("error").textContent = t(
                    "Tab unavailable|\u6807\u7B7E\u9875\u4E0D\u53EF\u7528|\u30BF\u30D6\u306A\u3057"
                  );
              };
              card2.append(visit);
              if (!reference) {
                card2.firstElementChild.append(card2.querySelector("strong"));
                const stats = document.createElement("dl");
                stats.className = "timing";
                for (const label2 of [
                  "Applied delay|\u5B9E\u9645\u5EF6\u8FDF|\u9069\u7528\u9045\u5EF6",
                  "Estimated residual|\u4F30\u8BA1\u6B8B\u5DEE|\u63A8\u5B9A\u6B8B\u5DEE",
                  "Trim|\u4EBA\u5DE5\u8865\u507F|\u5FAE\u8ABF\u6574",
                  "Audio history|\u53EF\u7528\u97F3\u9891|\u97F3\u58F0\u5C65\u6B74"
                ]) {
                  const dt = document.createElement("dt");
                  dt.textContent = t(label2);
                  stats.append(dt, document.createElement("dd"));
                }
                card2.querySelector("p").after(stats);
                const fold = document.createElement("details");
                fold.className = "fine";
                fold.innerHTML = "<summary>" + t("Fine adjustment|\u5FAE\u8C03|\u5FAE\u8ABF\u6574") + "</summary>";
                const row = card2.querySelector(".align").parentElement;
                row.before(fold);
                fold.append(row);
              }
            }
            if (!reference && !wide)
              timelines.set(
                card2,
                mountAlignment(card2, t, (op) => adjust(s, op))
              );
          }
          const card = el2("c" + s.id), q = (name) => card.querySelector(name);
          q("h2").textContent = s.title;
          q("output").textContent = s.applied.toFixed(1) + " ms";
          const status = q("strong");
          const setStatus = (tone2, label2) => {
            status.dataset.tone = tone2;
            status.textContent = label2;
          };
          const [tone, label] = labels[s.condition];
          setStatus(
            tone,
            t(label) + (s.condition === "buffering" && s.target > s.available * 1e3 ? " " + Math.ceil(s.target / 1e3 - s.available) + " s" : "")
          );
          if (s.condition === "acquiring" && d.mode === "video" && (!s.visual || !sources.find((a) => a.id === d.ref)?.visual))
            setStatus(
              tone,
              t("Connect both with video|\u4E24\u8DEF\u9700\u5F00\u542F\u753B\u9762|\u4E21\u65B9\u306E\u6620\u50CF\u304C\u5FC5\u8981")
            );
          q("p").textContent = t("Buffer|\u7F13\u51B2|\u30D0\u30C3\u30D5\u30A1") + " " + s.available.toFixed(1) + " / " + (s.pages - 1) + " s \xB7 " + t("Target|\u76EE\u6807|\u76EE\u6A19") + " " + Math.round(s.target) + " ms";
          if (!wide && reference) q("output").textContent = t("Picture|\u753B\u9762|\u6620\u50CF");
          const meter = q("meter");
          meter.value = s.peak ?? 0;
          meter.dataset.level = s.peak >= 1 ? "clip" : s.peak >= 0.8 ? "warning" : "normal";
          q("em").textContent = s.peak >= 1 ? t("Clip|\u524A\u6CE2|\u30AF\u30EA\u30C3\u30D7") : s.peak >= 0.8 ? t("High|\u504F\u9AD8|\u9AD8\u30EC\u30D9\u30EB") : "";
          q("small").textContent = "RMS " + (20 * Math.log10(s.rms || 0)).toFixed(1) + " dBFS \xB7 " + Math.round(s.volume * 100) + "%";
          if (!reference) {
            if (!wide)
              timelines.get(card)?.(
                d.viewer?.outputDelay ? { ...s, base: s.signed + d.viewer.outputDelay } : s
              );
            else {
              const trim = q("[data-key=trim]");
              trim.min = s.auto ? "-180000" : "0";
              q("label span").textContent = t(
                s.auto ? "Trim|\u5FAE\u8C03|\u5FAE\u8ABF\u6574" : "Delay|\u5EF6\u8FDF|\u9045\u5EF6"
              );
            }
            if (!wide) {
              const values = [
                s.applied.toFixed(1) + " ms",
                s.residual == null ? "\u2014" : Math.round(s.residual) + " ms",
                s.auto ? Math.round(s.trim) + " ms" : "\u2014",
                s.available.toFixed(1) + " / " + (s.pages - 1) + " s"
              ];
              card.querySelectorAll("dd").forEach((dd, i) => dd.textContent = values[i]);
            }
            q("[data-key=seek]").textContent = t("Rewind picture|\u56DE\u9000\u753B\u9762|\u6620\u50CF\u3092\u623B\u3059") + " " + (Math.abs(s.ms ?? 0) / 1e3).toFixed(2) + " s";
            q("[data-key=seek]").hidden = !wide || !(!d.viewer && s.confirmed && s.ms < -80);
            q("aside").textContent = (d.mode === "video" ? "" : s.audio?.background === false ? t("No steady background \xB7 |\u672A\u68C0\u6D4B\u5230\u6301\u7EED\u80CC\u666F \xB7 |\u74B0\u5883\u97F3\u4E0D\u8DB3 \xB7 ") : ["side", "cross"].includes(s.audio?.method) ? t("Center removed \xB7 |\u5DF2\u6D88\u9664\u5C45\u4E2D\u58F0 \xB7 |\u4E2D\u592E\u97F3\u9664\u53BB \xB7 ") : s.audio?.method === "broadband" ? t("Broadband agreement \xB7 |\u5BBD\u9891\u80CC\u666F\u4E00\u81F4 \xB7 |\u5E83\u5E2F\u57DF\u4E00\u81F4 \xB7 ") : t("Background mask \xB7 |\u80CC\u666F\u58F0\u7B5B\u9009 \xB7 |\u74B0\u5883\u97F3\u62BD\u51FA \xB7 ")) + t("Estimate|\u4F30\u7B97|\u63A8\u5B9A") + " " + (s.ms?.toFixed(1) ?? "\u2014") + " ms \xB7 " + t("Score \u2260 probability|\u8BC4\u5206\u975E\u6982\u7387|\u78BA\u7387\u3067\u306F\u306A\u3044") + " " + (s.confidence?.toFixed(2) ?? "\u2014") + (d.mode !== "audio" && !s.motion ? t(" \xB7 No motion| \xB7 \u65E0\u6709\u6548\u753B\u9762\u53D8\u5316| \xB7 \u52D5\u304D\u306A\u3057") : "") + (!d.viewer && s.confirmed && s.ms < -80 ? t(
              " \xB7 If DVR fails, pause the picture manually.| \xB7 \u65E0\u6CD5\u56DE\u9000\u65F6\u8BF7\u624B\u52A8\u6682\u505C\u753B\u9762\u3002| \xB7 \u624B\u52D5\u3067\u6620\u50CF\u3092\u4E00\u6642\u505C\u6B62\u3002"
            ) : "");
          }
          if (!wide && !reference)
            q("aside").textContent = !d.viewer && s.confirmed && s.ms < -80 ? t("Picture ahead|\u753B\u9762\u8D85\u524D|\u6620\u50CF\u304C\u5148\u884C") : s.conflict ? t(
              "Audio and video disagree|\u58F0\u97F3\u548C\u753B\u9762\u4E0D\u4E00\u81F4|\u97F3\u58F0\u3068\u6620\u50CF\u304C\u4E00\u81F4\u3057\u307E\u305B\u3093"
            ) : s.auto && !s.stable ? t(
              d.mode === "video" ? "Looking for shared motion|\u5BFB\u627E\u5171\u540C\u753B\u9762|\u5171\u901A\u6620\u50CF\u3092\u691C\u51FA\u4E2D" : "Listening for shared background sound|\u8BC6\u522B\u5171\u540C\u80CC\u666F\u58F0|\u5171\u901A\u306E\u74B0\u5883\u97F3\u3092\u691C\u51FA\u4E2D"
            ) : s.auto ? t("Estimate|\u4F30\u7B97|\u63A8\u5B9A") + " " + (s.ms / 1e3).toFixed(3) + " s" : "";
          if (!reference && s.auto) {
            q("p").textContent += " \xB7 " + t("Residual|\u6B8B\u5DEE|\u6B8B\u5DEE") + " " + (s.residual == null ? "\u2014" : Math.round(s.residual) + " ms") + " \xB7 " + t("Trim|\u5FAE\u8C03|\u5FAE\u8ABF\u6574") + " " + Math.round(s.trim) + " ms";
          }
          card.querySelectorAll("input").forEach((x) => {
            if (x.type !== "text" && document.activeElement !== x)
              x.value = s[x.dataset.key];
          });
          for (const k of ["mute", "solo", "mono", "normalize", "auto"])
            q("[data-key=" + k + "]")?.setAttribute("aria-pressed", String(!!s[k]));
          if (wide) {
            if (!reference)
              for (const k of ["voice", "bed"])
                q("." + k + "Value").textContent = Math.round(s[k] * 100) + "%";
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
        quick?.(d);
        recover(d);
        if (wide) {
          el2("mix").hidden = !d.ref;
          if (d.ref) {
            chart(el2("fft"), [d.spectrum]);
            el2("output").textContent = "FFT \xB7 0\u201324 kHz   /   Peak " + (20 * Math.log10(d.outPeak)).toFixed(1) + " dBFS";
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
            channels: d.sources.map(
              (s) => Object.fromEntries(
                "condition confirmed executed ms committed trim residual confidence evidenceAge evidenceLimit check resolution sampleRate channelCount t gaps pages available applied target audio video drift motion".split(" ").map((k) => [k, s[k]])
              )
            )
          };
          el2("diag").textContent = JSON.stringify(report, null, 2);
        }
      }
      var client = crypto.randomUUID();
      var seq = 0;
      var revision = 0;
      var queue = Promise.resolve();
      function adjust(s, op) {
        return call("align", {
          op,
          id: s.id,
          instance: s.instance,
          client,
          seq: ++seq
        });
      }
      function call(cmd, extra = {}) {
        if (cmd === "set" && "id" in extra)
          extra = {
            ...extra,
            instance: sources.find((s) => s.id === extra.id)?.instance
          };
        queue = queue.then(() => dispatch(cmd, extra));
        return queue;
      }
      async function dispatch(cmd, extra) {
        try {
          const data = await chrome.runtime.sendMessage({
            to: "host",
            compact: !wide,
            cmd,
            ...extra
          });
          if (data?.error || !data) throw Error(data?.error ?? "No response");
          if (cmd === "align" && data.ack !== extra.seq)
            throw Error(t("Adjustment expired|\u8C03\u6574\u5DF2\u8FC7\u671F|\u64CD\u4F5C\u304C\u7121\u52B9\u3067\u3059"));
          if (data.revision && data.revision <= revision && data.session === current?.session)
            return;
          if (el2("error").dataset.poll) {
            el2("error").textContent = "";
            delete el2("error").dataset.poll;
          }
          revision = data.revision ?? 0;
          if (cmd === "stop" || cmd === "remove") sources = [];
          render(data);
          if (cmd === "add" && data.sources.length > 1) {
            const preset = findMix(data);
            if (preset && localStorage.remember === "true") {
              await dispatch("preset", preset);
              if (preset.control && data.policy !== "auto") {
                el2("error").dataset.note = "true";
                el2("error").textContent = t(
                  "Saved player preference requires fresh consent.|\u4E0A\u6B21\u4F7F\u7528\u4E86\u81EA\u52A8\u753B\u9762\u8C03\u6574\uFF0C\u672C\u6B21\u9700\u91CD\u65B0\u6388\u6743\u3002|\u6620\u50CF\u306E\u81EA\u52D5\u8ABF\u6574\u306B\u306F\u518D\u8A31\u53EF\u304C\u5FC5\u8981\u3067\u3059\u3002"
                );
              }
            }
          }
        } catch (e) {
          el2("error").removeAttribute("data-note");
          if (cmd === "get") {
            if (el2("error").textContent) return;
            el2("error").dataset.poll = "1";
          } else delete el2("error").dataset.poll;
          const reason = String(e).replace(/^(Error: )+/, "");
          if (["Preset mapping changed", "Stale adjustment", "Stale source"].includes(
            reason
          )) {
            el2("error").textContent = t(
              "Sources changed. Try again.|\u6765\u6E90\u5DF2\u53D8\u5316\uFF0C\u8BF7\u91CD\u65B0\u64CD\u4F5C\u3002|\u5165\u529B\u304C\u5909\u308F\u308A\u307E\u3057\u305F\u3002\u518D\u8A66\u884C\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
            );
            return;
          }
          el2("error").textContent = reason === "Source limit" ? t(
            "Four sources connected. Release one to continue.|\u6700\u591A\u8FDE\u63A5\u56DB\u8DEF\uFF0C\u8BF7\u5148\u65AD\u5F00\u4E00\u8DEF\u3002|\u6700\u59274\u5165\u529B\u3067\u3059\u30021\u3064\u89E3\u9664\u3057\u3066\u304F\u3060\u3055\u3044\u3002"
          ) : reason === "Open CastPhase on a media tab" ? t(
            "Open CastPhase on the tab playing your media.|\u8BF7\u5728\u6B63\u5728\u64AD\u653E\u5A92\u4F53\u7684\u6807\u7B7E\u9875\u6253\u5F00 CastPhase\u3002|\u518D\u751F\u4E2D\u306E\u30BF\u30D6\u3067 CastPhase \u3092\u958B\u3044\u3066\u304F\u3060\u3055\u3044\u3002"
          ) : reason;
        }
      }
      main.onclick = (e) => {
        const x = e.target.closest("button");
        if (!x?.dataset.key) return;
        const k = x.dataset.key, id = Number(x.closest("article")?.dataset.id);
        el2("error").textContent = "";
        el2("error").removeAttribute("data-note");
        if (k === "add") {
          const button = x;
          button.disabled = true;
          button.textContent = t("Connecting\u2026|\u8FDE\u63A5\u4E2D\u2026|\u63A5\u7D9A\u4E2D\u2026");
          const hd = !sources.length && el2("hd").checked;
          void call("add", {
            hd,
            quality: localStorage.quality || "source",
            control: !sources.length && el2("control").checked,
            visual: hd || localStorage.visual === "true"
          }).finally(() => {
            button.disabled = false;
            void call("get");
          });
          return;
        }
        if (k === "forget") {
          localStorage.removeItem("mix");
          el2("error").dataset.note = "true";
          el2("error").textContent = t("Cleared|\u5DF2\u6E05\u9664|\u524A\u9664\u3057\u307E\u3057\u305F");
          return;
        }
        if (k === "save") {
          if (!saveMix(current)) {
            el2("error").textContent = t(
              "Reconnect before saving|\u8BF7\u91CD\u65B0\u8FDE\u63A5\u540E\u518D\u4FDD\u5B58|\u518D\u63A5\u7D9A\u3057\u3066\u304F\u3060\u3055\u3044"
            );
            return;
          }
          el2("error").dataset.note = "true";
          el2("error").textContent = t("Saved locally|\u5DF2\u672C\u5730\u4FDD\u5B58|\u4FDD\u5B58\u3057\u307E\u3057\u305F");
          return;
        }
        if (k === "load") {
          if (!recall(current, t, (m) => void call("preset", m))) {
            el2("error").textContent = t("No saved mix|\u5C1A\u672A\u4FDD\u5B58|\u672A\u4FDD\u5B58");
            return;
          }
          return;
        }
        if (k === "sink") {
          navigator.mediaDevices.selectAudioOutput().then((x2) => call("sink", { value: x2.deviceId })).catch((e2) => el2("error").textContent = String(e2));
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
        if (k === "auto") {
          void adjust(
            sources.find((s) => s.id === id),
            { kind: "toggle", value: 0 }
          );
          return;
        }
        if (["mute", "solo", "mono", "normalize"].includes(k))
          void call("set", {
            id,
            key: k,
            value: x.getAttribute("aria-pressed") !== "true"
          });
        else void call(k, { id, visual: localStorage.visual === "true" });
      };
      main.onchange = (e) => {
        const x = e.target;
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
            id: Number(x.closest("article").dataset.id),
            key: x.dataset.key,
            value: x.valueAsNumber
          });
      };
      void call("get");
      var polling = false;
      setInterval(() => {
        if (!polling) {
          polling = true;
          void call("get").finally(() => {
            polling = false;
          });
        }
      }, 350);
    }
  });
  require_ui();
})();
