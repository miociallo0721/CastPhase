import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const visual = !!process.env.VISUAL;
const wrongTab = !!process.env.WRONG_TAB;
const onDemand = wrongTab || !!process.env.ON_DEMAND;
const reverse = !!process.env.REVERSE;
const clip = reverse
  ? execFileSync(
      "ffmpeg",
      [
        "-v",
        "error",
        "-f",
        "lavfi",
        "-i",
        visual
          ? "nullsrc=s=16x10:r=5,geq=lum='125+95*sin((X+17*Y+1)*floor(N/2)*1.7389)':cb=128:cr=128,scale=160:100:flags=neighbor"
          : "testsrc2=s=160x90:r=10",
        "-f",
        "lavfi",
        "-i",
        "anoisesrc=amplitude=0.35:sample_rate=48000:seed=12,tremolo=f=3.05:d=0.86",
        "-t",
        "80",
        "-c:v",
        "libvpx",
        "-deadline",
        "realtime",
        "-c:a",
        "libopus",
        "-f",
        "webm",
        "-",
      ],
      { maxBuffer: 16000000 },
    )
  : null;
const speech = !!process.env.SPEECH;
function narration(language, text) {
  const wav = execFileSync("espeak-ng", ["-v", language, "--stdout", text], {
    maxBuffer: 4e6,
  });
  return execFileSync(
    "ffmpeg",
    ["-loglevel", "error", "-i", "-", "-ar", "48000", "-f", "s16le", "-"],
    { input: wav, maxBuffer: 4e6 },
  ).toString("base64");
}
const commentary = speech
  ? {
      "/a": narration(
        "en",
        "The cars are racing through the final corner. He has taken the lead and the crowd is on their feet!",
      ),
      "/b": narration(
        "fr",
        "Voici la dernière ligne droite. Les spectateurs applaudissent et les pilotes se rapprochent de la ligne.",
      ),
    }
  : {};
const server = createServer((req, res) => {
  if (clip) {
    if (req.url === "/clip") {
      res.end(clip);
      return;
    }
    res.setHeader("Content-Type", "text/html");
    res.end(`<title>Local ${req.url}</title><button>Play</button><video width="320" loop></video><script>
 const v=document.querySelector("video")
 document.querySelector("button").onclick=async()=>{
 v.src=URL.createObjectURL(new Blob([await (await fetch('/clip')).arrayBuffer()],{type:"video/webm"}))
 await v.play()
 v.currentTime=5+Date.now()/1000%15
 }</script>`);
    return;
  }
  if (req.url.startsWith("/voice") && speech) {
    res.end(
      Buffer.from(commentary[req.url.slice(6)] ?? commentary["/b"], "base64"),
    );
    return;
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(`<title>${req.url === "/a" ? "Stadium feed · Main camera" : req.url === "/c" ? "Crowd · Alternate audio" : "Trackside · Commentary"}</title><button>Play</button><script>
document.querySelector('button').onclick=async()=>{
const voice=${speech}?new Int16Array(await (await fetch('/voice'+location.pathname)).arrayBuffer()):null;
const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;canvas.style='position:fixed;inset:0;width:100%;height:100%';document.body.append(canvas)
const g=canvas.getContext('2d')
function paint(){if(window.freeze){setTimeout(paint,100);return}let n=Math.floor((Date.now()+${req.url === "/a" ? 0 : 800})/400)
for(let i=0;i<144;i++){g.fillStyle='hsl(165,60%,'+(50+40*Math.sin((i+1)*n*${process.env.SLOW ? 0.0017 : 1.7389}))+ '%)';g.fillRect(i%16*40,Math.floor(i/16)*40,40,40)}
setTimeout(paint,100)}if(${visual})paint()
const c=new AudioContext({sampleRate:44100,latencyHint:'playback'}),b=c.createBuffer(voice?2:1,48000*40,48000),p=b.getChannelData(0)
let seed=321
for(let i=0;i<p.length;i++){seed=seed*16807%2147483647;p[i]=(seed/2147483647-.5)*(.2+.15*Math.sin(i*.0004))}
if(voice){
 const right=b.getChannelData(1)
 for(let i=0;i<p.length;i++){
  const call=voice[i%voice.length]/65536,bed=p[i]*.3
  p[i]=call+bed;right[i]=call+bed*.3
 }
}
await c.resume()
let source
window.schedule=(start)=>{
 if(source)source.stop()
 const s=source=c.createBufferSource();s.buffer=b;s.loop=true;s.connect(c.destination)
 const at=c.currentTime,wall=Date.now()
 window.sourceClock=()=>({slipMs:Math.round((c.currentTime-at)*1000-(Date.now()-wall)),latency:c.outputLatency})
 const when=start??wall+250
 s.start(at+(when-wall)/1000,(when/1000%40+${req.url === "/a" ? 0 : 0.75})%40)
}
window.schedule()}

</script>`);
});
server.listen(0, "127.0.0.1");
const path = process.cwd() + "/dist";
const c = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: false,
  args: [
    "--disable-extensions-except=" + path,
    "--load-extension=" + path,
    "--no-sandbox",
    ...(onDemand
      ? [
          "--auto-select-tab-capture-source-by-title=Local /" +
            (wrongTab ? "b" : "a"),
        ]
      : []),
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    ...(process.env.AUDIT
      ? [
          "--disable-background-timer-throttling",
          "--disable-renderer-backgrounding",
        ]
      : []),
  ],
  viewport: { width: 1280, height: 800 },
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (k) => execFileSync("xdotool", ["key", k]);
try {
  const sw = c.serviceWorkers()[0] ?? (await c.waitForEvent("serviceworker"));
  console.log(c.browser()?.version(), sw.url());
  const base = sw.url().replace("background.js", "index.html");
  const panel = await c.newPage();
  panel.on("pageerror", console.log);
  await panel.goto(base + "#console");
  if (!process.env.AUDIT)
    await panel.evaluate(() => (localStorage.theme = "dark"));
  await panel.evaluate((v) => (localStorage.visual = v), visual);
  await panel.reload();
  async function connect(name, addSteps) {
    const p = await c.newPage();
    if (reverse || visual) await p.setViewportSize({ width: 480, height: 270 });
    await p.goto("http://127.0.0.1:" + server.address().port + "/" + name);
    await p.click("button");
    await sleep(600);
    key("alt+shift+u");
    await sleep(1800);
    console.log(c.pages().map((p) => p.url()));
    const popup = process.env.AUDIT
      ? null
      : c.pages().find((p) => p.url() === base);
    if (popup) {
      if (reverse && !onDemand && name === "a") {
        await popup.click("#optional summary");
        await popup.check("#hd");
      }
      await popup.click("[data-key=add]");
    } else {
      key("Tab");
      key("Tab");
      key("Tab");
      if (reverse && !onDemand && name === "a") {
        key("Tab");
        key("Tab");
        key("space");
        key("Tab");
        key("Tab");
        key("space");
        for (let i = 0; i < 4; i++) key("shift+Tab");
      }
      if (name === "c") {
        assert.equal(addSteps, 3);
      }
      key("Return");
    }
    await panel.waitForFunction(
      (n) => document.querySelectorAll("article").length >= n,
      name.charCodeAt(0) - 96,
      { timeout: 10000 },
    );
    console.log((await panel.innerText("main")).slice(0, 400));
    key("Escape");
    return p;
  }
  if (reverse) {
    const pic = await connect("a"),
      voice = await connect("b");
    const send = (cmd, extra = {}) =>
      panel.evaluate(
        ([cmd, extra]) =>
          chrome.runtime.sendMessage({ to: "host", cmd, ...extra }),
        [cmd, extra],
      );
    const state = await send("get");
    console.log(
      "sources",
      state.sources.map((s) => [s.hd, s.signal, s.title]),
    );
    assert.equal(state.sources[0].hd, !onDemand);
    await pic.evaluate(() => document.querySelector("video").play());
    const wait = async (fn) => {
      const trace = [];
      let lastRequest;

      let d;
      for (let i = 0; i < 85; i++) {
        d = await send("get");
        if (fn(d)) return d;
        const row = d.sources[1];
        if (row && row.request !== lastRequest) {
          lastRequest = row.request;
          const a = row.audio;
          trace.push({
            request: lastRequest,
            watermarks: row.watermarks,
            health: d.sessionHealth,
            state: row.condition,
            lag: a?.ms,
            score: a?.score,
            margin: a?.margin,
            peak: a?.peak,
            coverage: a?.coverage,
            windows: a?.windows,
            beds: a?.beds,
            valid: a?.valid,
            conflict: row.conflict,
            video: row.video?.lag,
            applied: row.applied,
            residual: row.residual,
          });
          if (trace.length > 10) trace.shift();
        }
        await sleep(300);
      }
      console.log(
        "Deadline",
        fn.toString(),
        JSON.stringify(trace),
        d.request,
        d.cost,
        d.events,
        d.sources.map((s) => [
          s.t,
          s.watermarks,
          s.gaps,
          s.rms,
          s.audio?.peak,
          s.target,
          s.applied,
        ]),
        await Promise.all(
          [pic, voice].map((p) =>
            p.evaluate(() => document.querySelector("video").currentTime),
          ),
        ),
      );
      throw Error(
        JSON.stringify([
          d.correction,
          d.viewer,
          d.videoError,
          d.sources.map((s) => [
            s.signal,
            s.ms,
            s.stable,
            s.video,
            s.audio?.score,
            s.condition,
            s.resolution,
          ]),
        ]),
      );
    };
    if (visual) await send("mode", { value: "video" });
    const now = await pic.evaluate(
      () => document.querySelector("video").currentTime,
    );
    await voice.evaluate(
      (t) => (document.querySelector("video").currentTime = t - 1.2),
      now,
    );
    await send("reset");
    await panel.bringToFront();
    const late = await wait(
      (d) => d.sources[1].stable && d.sources[1].ms < -900,
    );
    console.log("lead", late.sources[1].ms);
    await panel.click("[data-action=probe]");
    const probed = await wait((d) => d.correction.phase === "ready");
    console.log(probed.correction);
    assert(probed.correction.seekable);
    const windowPromise = c.waitForEvent("page", { timeout: 10000 });
    await panel.click("[data-action=viewer]");
    const win = await windowPromise;
    win.on("pageerror", console.error);
    if (onDemand) {
      await wait((d) => d.viewer?.selecting && d.sessionHealth === "buffering");
      await win.getByText("Select picture tab").click();
    }
    if (wrongTab) {
      const rejected = await wait(
        (d) => d.videoError === "source" && !d.viewer,
      );
      assert.notEqual(rejected.sessionHealth, "locked");
      assert.equal(rejected.sources[0].applied, 0);
      assert.equal(await pic.locator('canvas[id^="castphase-"]').count(), 0);
      await win.close();
      await send("stop");
      console.log("WRONG TAB REJECTED");
    } else {
      console.log("viewer", (await wait((d) => d.viewer?.playing)).viewer);
      console.log("viewer label", await win.locator("output").innerText());
      assert(
        await win.evaluate(() =>
          document
            .querySelector("canvas")
            .getContext("2d")
            .getImageData(
              0,
              0,
              document.querySelector("canvas").width,
              document.querySelector("canvas").height,
            )
            .data.some((v, i) => i % 4 !== 3 && v > 65),
        ),
      );
      const aligned = await wait(
        (d) =>
          d.viewer?.playing &&
          d.sessionHealth === "locked" &&
          Number.isFinite(d.sources[1].residual),
      );
      assert(aligned.viewer.measured > 800);
      assert(Math.abs(aligned.sources[1].residual) <= (visual ? 150 : 80));
      console.log(
        "decoded delayed video",
        aligned.viewer.measured,
        aligned.sources[1].residual,
      );
      await win.close();
      await wait((d) => !d.viewer);
      await panel.bringToFront();
      await voice.evaluate(
        (t) => (document.querySelector("video").currentTime = t - 1.2),
        await pic.evaluate(() => document.querySelector("video").currentTime),
      );
      await send("reset");
      await wait((d) => d.sources[1].stable && d.sources[1].ms < -900);
      const startCorrection = Date.now();
      await panel.click("[data-action=auto]");
      console.log("realigning");
      await sleep(500);
      console.log(
        "player response",
        (await send("get")).correction,
        await panel.innerText("#error"),
      );
      await wait((d) => d.correction.phase === "done");
      assert.equal(
        await pic.evaluate(() => document.querySelector("video").playbackRate),
        1,
      );
      console.log("retained", (await send("get")).correction);
      const compensated = await wait(
        (d) =>
          d.sources[1].stable &&
          Math.abs(d.sources[1].ms - d.sources[1].applied) < 160,
      );
      console.log(
        "post-seek residual",
        compensated.sources[1].ms - compensated.sources[1].applied,
      );
      const synced = await wait(
        (d) => d.sources[1].stable && Math.abs(d.sources[1].ms) < 160,
      );
      console.log(
        "after seek",
        synced.sources[1].ms,
        "elapsed",
        Date.now() - startCorrection,
        "ms",
        synced.correction.result,
      );
      assert(
        ["aligned", "partial"].includes(synced.correction.result) ||
          synced.correction.result === "verifying",
      );

      const verified = await wait((d) =>
        ["aligned", "partial"].includes(d.correction.result),
      );
      console.log(
        "Reverified",
        verified.correction.result,
        verified.correction.residual,
        Date.now() - startCorrection,
      );
      await pic.evaluate(
        () => (document.querySelector("video").currentTime += 1.5),
      );
      await send("reset");
      await wait((d) => d.sources[1].stable && d.sources[1].ms < -900);
      await panel.click("[data-action=pause]");
      await pic.waitForFunction(() => document.querySelector("video").paused);
      await wait((d) => d.correction.phase === "done");
      assert(
        !(await pic.evaluate(() => document.querySelector("video").paused)),
      );
      await send("stop");
      console.log("REVERSE PASS");
    }
  } else if (process.env.ADAPTIVE) {
    // Exercise a known tap with real tab audio independently of DSP lock time.
    await connect("a");
    await connect("b");
    await panel.bringToFront();
    const diag = async () =>
      JSON.parse(await panel.locator("#diag").textContent());
    const aux = panel.locator("article").last();
    await aux.locator("[data-key=auto]").click();
    await aux.locator("[data-key=trim]").fill("310");
    await aux.locator("[data-key=trim]").press("Tab");
    await panel.waitForFunction(() =>
      JSON.parse(document.querySelector("#diag").textContent).channels.every(
        (s) => s.pages >= 31,
      ),
    );
    assert.equal((await diag()).channels[1].applied, 310);
    const view = await c.newPage();
    await view.goto(base);
    await view.locator(".sourceRow").last().click();
    await view
      .locator("main")
      .screenshot({ path: "artifacts/screenshots/source.png" });
    await view.click("#back");
    await view.click("#expand");
    assert(!(await view.locator(".ruler").isVisible()));
    await view
      .locator("main")
      .screenshot({ path: "artifacts/screenshots/sync.png" });
    await view.click(".fine summary");
    await view
      .locator("main")
      .screenshot({ path: "artifacts/screenshots/trim.png" });
    await view.close();
    await panel.bringToFront();

    const initial = await diag();
    await panel.waitForFunction(
      () => {
        const d = JSON.parse(document.querySelector("#diag").textContent);
        return d.channels[0].pages === 6 && d.channels[1].pages === 11;
      },
      undefined,
      { timeout: 45000 },
    );
    const reduced = await diag();
    assert(reduced.ringMiB < initial.ringMiB);
    assert.equal(reduced.channels[1].applied, 310);
    await aux.locator("[data-key=trim]").fill("15000");
    await aux.locator("[data-key=trim]").press("Tab");
    await panel.waitForFunction(
      () =>
        JSON.parse(document.querySelector("#diag").textContent)
          .sessionHealth === "buffering",
    );
    assert.equal((await diag()).channels[1].applied, 310);
    await panel.waitForFunction(
      () =>
        JSON.parse(document.querySelector("#diag").textContent).channels[1]
          .applied === 15000,
    );
    console.log(
      "Adaptive MiB",
      initial.ringMiB,
      reduced.ringMiB,
      (await diag()).ringMiB,
    );
    await aux.locator("[data-key=trim]").fill("310");
    await aux.locator("[data-key=trim]").press("Tab");

    await panel.waitForFunction(
      () =>
        JSON.parse(document.querySelector("#diag").textContent).channels[1]
          .applied === 310,
    );
    await panel.locator("[data-key=stop]").click();
    await panel.waitForFunction(() => !document.querySelector("article"));
    console.log("ADAPTIVE PASS");
  } else if (process.env.AUDIT) {
    const { audit } = await import("./appearance.mjs");
    await audit({ c, panel, base, connect });
  } else {
    for (const name of ["a", "b"]) await connect(name);
    await panel.bringToFront();
    await panel.screenshot({ path: "artifacts/screenshots/acquire.png" });
    if (process.env.CLOCKED) {
      const at = Date.now() + 600;
      await Promise.all(
        c
          .pages()
          .filter((p) => p.url().startsWith("http://127."))
          .map((p) => p.evaluate((at) => window.schedule(at), at)),
      );
      await panel.evaluate(() =>
        chrome.runtime.sendMessage({ to: "host", cmd: "reset" }),
      );
    }
    if (visual) await panel.selectOption("#mode", "video");
    if (process.env.SHOTS) {
      const ui = await c.newPage();
      await ui.goto(base);
      await ui.waitForSelector("#quick");
      await ui.click("#prefsButton");
      await ui.selectOption("#language", "1");
      await ui.waitForSelector("#quick");
      await ui.click("#prefsButton");
      await ui
        .locator("main")
        .screenshot({ path: "artifacts/screenshots/settings.png" });
      await ui.click("#back");
      await ui.locator("[data-route=mix]").click();
      await ui.waitForSelector("[data-route=mix][aria-pressed=true]");
      await ui.locator("#master").focus();
      await ui.keyboard.press("ArrowLeft");
      await panel.waitForFunction(
        () =>
          JSON.parse(document.querySelector("#diag").textContent)
            .masterVolume === 0.99,
      );
      await ui.locator("[data-route=replace]").click();
      for (const collection of ["signature", "studio", "future"]) {
        await panel.locator("input[value=" + collection + "]").check();
        for (const theme of ["dark", "light"]) {
          await panel.selectOption("#theme", theme);
          await ui.waitForSelector(
            "html[data-mode=" + theme + "][data-collection=" + collection + "]",
          );
          await sleep(350);
          await ui.locator("main").screenshot({
            path: "artifacts/screenshots/" + collection + "-" + theme + ".png",
          });
        }
      }
      await panel.selectOption("#theme", "dark");
      await panel.locator("input[value=signature]").check();
      await ui.click("#expand");
      await ui.click(".fine summary");
      await ui.locator(".ruler").waitFor();
      await ui.click("#back");
      await ui.click("#prefsButton");
      await ui.selectOption("#language", "0");
      await ui.waitForSelector("#quick");
      await ui
        .locator("main")
        .screenshot({ path: "artifacts/screenshots/popup.png" });
      await ui.close();
      await panel.bringToFront();
      console.log("QUICK PASS");
    }
    // Read status and measurements in one render, before a screenshot or the next poll.
    const snapshot = await panel
      .waitForFunction(
        () => {
          if (
            document.querySelector("article strong[data-tone=success]")
              ?.textContent !== "Locked"
          )
            return false;
          return JSON.parse(document.querySelector("#diag").textContent);
        },
        undefined,
        { timeout: 18000 },
      )
      .catch(async (e) => {
        console.log(await panel.locator("#diag").textContent());
        throw e;
      });
    const locked = await snapshot.jsonValue();
    await panel.screenshot({
      path: visual
        ? "artifacts/screenshots/visual.png"
        : "artifacts/screenshots/console.png",
    });
    console.log((await panel.innerText("main")).slice(0, 600));
    assert.equal(await panel.locator("article").count(), 2);

    const diag = async () =>
      JSON.parse(await panel.locator("#diag").textContent());

    console.log(JSON.stringify(locked));
    console.log(
      "Source clocks",
      await Promise.all(
        c
          .pages()
          .filter((p) => p.url().startsWith("http://127."))
          .map((p) => p.evaluate(() => window.sourceClock?.())),
      ),
    );
    assert(
      visual
        ? Math.abs(locked.channels[1].applied - 800) <= 200
        : Math.abs(locked.channels[1].applied - 750) < 100,
    );
    assert(locked.outPeak > 0);
    if (speech) assert.equal(locked.channels[1].audio.method, "side");
    if (process.env.PLUS) {
      const read = () =>
        panel.evaluate(() =>
          chrome.runtime.sendMessage({ to: "host", cmd: "get" }),
        );
      const before = await read();
      await panel.click("[data-key=check]");
      await panel.waitForFunction(
        () =>
          JSON.parse(document.querySelector("#diag").textContent).channels[1]
            .check?.pending,
      );
      assert.equal((await read()).sources[1].target, before.sources[1].target);
      await panel.waitForFunction(
        () =>
          JSON.parse(document.querySelector("#diag").textContent).channels[1]
            .check?.pending === false,
      );
      const checked = (await read()).sources[1].check;
      console.log("Read-only check", checked);
      assert(
        Number.isFinite(checked.residual) &&
          checked.request > before.request &&
          checked.epoch > before.epoch,
      );
      assert(checked.watermarks.every((t) => t > before.sources[1].t));
      await panel.click("#sourcesMenu summary");
      await panel
        .locator("#sourcesMenu div button")
        .first()
        .waitFor({ timeout: 4500 });
      await panel.click("#sourcesMenu summary");
      await panel.click(".focusMix summary");
      await panel.locator("[data-key=bed]").press("Home");
      await panel.waitForFunction(
        () => document.querySelector(".bedValue").textContent === "0%",
      );
      await panel.click("[data-key=save]");
      await panel.locator("[data-key=bed]").press("End");
      await panel.waitForFunction(
        () => document.querySelector(".bedValue").textContent === "100%",
      );
      await panel.click("[data-key=load]");
      await panel.waitForFunction(
        () => document.querySelector(".bedValue").textContent === "0%",
      );
      await panel.locator("[data-key=bed]").press("End");
      await panel.click(".focusMix summary");
      assert(await sw.evaluate(() => chrome.action.getBadgeText({})));
      console.log("PLUS PASS");
    }
    if (process.env.INTERRUPT && visual) {
      const input = c.pages().find((p) => p.url().endsWith("/b"));
      await panel.waitForFunction(
        () =>
          JSON.parse(document.querySelector("#diag").textContent)
            .sessionHealth === "locked",
      );
      await input.evaluate(() => (window.freeze = true));
      await panel.waitForFunction(
        () =>
          JSON.parse(document.querySelector("#diag").textContent).channels[1]
            .condition === "holding",
      );
      const held = (await diag()).channels[1];
      await sleep(2000);
      assert.equal((await diag()).channels[1].target, held.target);
      assert.equal((await diag()).sessionHealth, "holding");
      await panel.click("[data-key=check]");
      await panel.waitForFunction(
        () =>
          JSON.parse(document.querySelector("#diag").textContent).channels[1]
            .check?.pending,
      );
      await panel.waitForFunction(
        () =>
          JSON.parse(document.querySelector("#diag").textContent).channels[1]
            .check?.pending === false,
      );
      const stale = await diag();
      assert.equal(stale.channels[1].check.residual, undefined);
      assert.equal(stale.sessionHealth, "holding");
      assert.equal(stale.channels[1].target, held.target);
      const resume = Date.now();
      await input.evaluate(() => (window.freeze = false));
      await panel.waitForFunction(
        () =>
          JSON.parse(document.querySelector("#diag").textContent).channels[1]
            .condition === "locked",
      );
      console.log("HELD AND RECOVERED", held.target, Date.now() - resume);
    }
    if (Number(process.env.LIVE_SECONDS) > 0) {
      const end = Date.now() + Number(process.env.LIVE_SECONDS) * 1000;
      let last = locked.channels[0].t;
      while (Date.now() < end) {
        await sleep(Math.min(30000, Math.max(1000, end - Date.now())));
        const reading = await diag();
        assert.equal(reading.context, "running");
        assert.equal(reading.channels.length, 2);
        assert(reading.channels[0].t > last);
        last = reading.channels[0].t;
        console.log(
          "playback",
          last,
          reading.channels[1].condition,
          reading.channels[1].gaps,
          reading.workerMs,
        );
      }
    }
    // Stop the host worker while the offscreen graph remains alive.
    const client = await c.newCDPSession(panel);
    const versions = [];
    client.on("ServiceWorker.workerVersionUpdated", (e) =>
      versions.push(...e.versions),
    );
    await client.send("ServiceWorker.enable");
    await sleep(300);
    const version = versions.find(
      (x) => x.scriptURL === sw.url() && x.runningStatus === "running",
    );
    if (version) {
      await client.send("ServiceWorker.stopWorker", {
        versionId: version.versionId,
      });
      await sleep(1500);
      assert(
        (await diag()).channels[1].available > locked.channels[1].available,
      );
      console.log("Worker restarted");
    }
    if (!visual || process.env.SHOTS) {
      const popupPage = await c.newPage();
      await popupPage.setViewportSize({ width: 404, height: 600 });
      await popupPage.goto(base);
      await popupPage.locator("article").last().waitFor({ state: "attached" });
      await sleep(320);
      assert.equal(await popupPage.inputValue("#route"), "replace");
      await popupPage
        .locator("main")
        .screenshot({ path: "artifacts/screenshots/popup.png" });
      await popupPage.click(".sourceRow:nth-child(2)");
      await popupPage.locator(".gain:visible").waitFor();
      await popupPage
        .locator("main")
        .screenshot({ path: "artifacts/screenshots/source.png" });
      assert(!(await popupPage.locator("#quick").isVisible()));
      await popupPage.keyboard.press("Escape");
      assert(
        await popupPage
          .locator(".sourceRow:nth-child(2)")
          .evaluate((x) => x === document.activeElement),
      );
      await popupPage.click("#expand");
      assert(!(await popupPage.locator(".ruler").isVisible()));
      await popupPage
        .locator("main")
        .screenshot({ path: "artifacts/screenshots/sync.png" });
      await popupPage.click(".fine summary");
      const control = popupPage.locator(".ruler");
      const input = popupPage.locator(".adjust input");
      await popupPage.locator("[data-key=auto]").click();
      await popupPage
        .locator("article")
        .getByText("Manual", { exact: true })
        .waitFor();
      async function expectDelay(ms) {
        await panel.waitForFunction(
          (v) =>
            JSON.parse(document.querySelector("#diag").textContent).channels[1]
              .applied === v,
          ms,
          { timeout: 4000 },
        );
      }
      await input.fill("0.750s");
      await input.press("Enter");
      await expectDelay(750);
      await popupPage.locator('[data-step="100"]').evaluate((b) => {
        for (let i = 0; i < 3; i++) b.click();
      });
      await expectDelay(1050);
      const bump = (page) =>
        page.evaluate(async () => {
          const send = (fields) =>
            chrome.runtime.sendMessage({ to: "host", ...fields });
          const { id, instance } = (await send({ cmd: "get" })).sources[1];
          const operation = {
            cmd: "align",
            id,
            instance,
            seq: 1,
            client: crypto.randomUUID(),
            op: { kind: "delta", value: 50 },
          };
          const result = await send(operation);
          await send(operation);
          return result.ack;
        });
      assert.deepEqual(
        await Promise.all([bump(panel), bump(popupPage)]),
        [1, 1],
      );
      await expectDelay(1150);
      await control.press("Home");
      await expectDelay(0);
      await input.fill("1.050s");
      await input.press("Enter");
      await expectDelay(1050);
      await input.fill("+100ms");
      await input.press("Enter");
      await expectDelay(1150);
      await control.evaluate((el) => {
        for (let i = 0; i < 10; i++)
          el.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "ArrowLeft",
              shiftKey: true,
              repeat: true,
            }),
          );
      });
      await expectDelay(1140);
      await popupPage.locator("[data-key=auto]").evaluate((el) => {
        el.click();
        el.click();
      });
      await popupPage.waitForFunction(
        () => document.querySelector(".adjust input").value === "1.140",
      );
      await expectDelay(1140);
      await input.fill("320ms");
      await input.press("Enter");
      await expectDelay(320);
      await popupPage.locator('[data-step="100"]').click();
      await expectDelay(420);
      await control.press("ArrowLeft");
      await expectDelay(410);
      await control.press("Shift+ArrowRight");
      await expectDelay(411);
      const box = await control.boundingBox();
      await popupPage.mouse.move(box.x + 50, box.y + 10);
      await popupPage.mouse.down();
      await popupPage.mouse.move(box.x + 90, box.y + 10);
      await popupPage.mouse.up();
      await expectDelay(511);
      await control.press("Home");
      await expectDelay(0);
      await popupPage.locator("[data-key=auto]").click();
      await popupPage.locator("[data-key=auto][aria-pressed=true]").waitFor();
      console.log("Timing controls passed");
      await popupPage.click("#back");
      await popupPage.click("#prefsButton");
      await popupPage.selectOption("#language", "1");
      await popupPage.getByText("控制台").waitFor({ state: "attached" });
      await popupPage.click("#prefsButton");
      await popupPage.selectOption("#language", "2");
      await popupPage.getByText("コンソール").waitFor({ state: "attached" });
      await popupPage.close();
      await panel.bringToFront();
    }
    const aux = panel.locator("article").last();
    await aux.locator("[data-key=auto]").click();
    await aux.locator("[data-key=trim]").fill("310");
    await aux.locator("[data-key=trim]").press("Tab");
    await sleep(800);
    await panel.screenshot({ path: "artifacts/screenshots/manual.png" });
    assert.equal((await diag()).channels[1].applied, 310);
    await panel.selectOption("#route", "replace");
    await aux.locator("[data-key=mute]").click();
    await sleep(900);
    assert((await diag()).outPeak < 0.00001);
    await aux.locator("[data-key=mute]").click();
    await sleep(700);
    assert((await diag()).outPeak > 0);
    await panel.locator("[data-key=save]").click();
    await panel.locator("[data-key=load]").click();
    const tab = c.pages().find((p) => p.url().endsWith("/b"));
    await aux.locator("[data-key=ref]").click();
    await sleep(500);
    assert((await aux.innerText()).includes("REFERENCE"));
    await tab.reload();
    await sleep(500);
    await tab.close();
    await sleep(900);
    assert.equal(await panel.locator("article").count(), 1);
    await panel.locator("[data-key=stop]").click();
    await sleep(900);
    assert.equal(await panel.locator("article").count(), 0);
    assert.equal(
      await c
        .serviceWorkers()[0]
        .evaluate(
          async () =>
            (await chrome.tabCapture.getCapturedTabs()).filter(
              (x) => x.status === "active",
            ).length,
        ),
      0,
    );
    console.log("PASS");
  }
} catch (error) {
  console.error("Browser scenario", {
    reverse,
    visual,
    onDemand,
    wrongTab,
    speech,
  });
  for (const page of c.pages()) {
    if (page.url().startsWith("chrome-extension://")) {
      console.error(
        page.url().split("#")[0],
        await page
          .evaluate(() => document.querySelector("#diag,output")?.textContent)
          .catch(() => null),
      );
    }
  }
  throw error;
} finally {
  await c.close();
  server.close();
}
