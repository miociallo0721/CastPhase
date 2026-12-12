import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const visual = !!process.env.VISUAL;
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
function paint(){let n=Math.floor((Date.now()+${req.url === "/a" ? 0 : 800})/400)
for(let i=0;i<144;i++){g.fillStyle='hsl(165,60%,'+(50+40*Math.sin((i+1)*n*${process.env.SLOW ? 0.0017 : 1.7389}))+ '%)';g.fillRect(i%16*40,Math.floor(i/16)*40,40,40)}
requestAnimationFrame(paint)}paint()
const c=new AudioContext({sampleRate:48000}),b=c.createBuffer(voice?2:1,48000*40,48000),p=b.getChannelData(0)
let seed=321
for(let i=0;i<p.length;i++){seed=seed*16807%2147483647;p[i]=(seed/2147483647-.5)*(.2+.15*Math.sin(i*.0004))}
if(voice){
 const right=b.getChannelData(1)
 for(let i=0;i<p.length;i++){
  const call=voice[i%voice.length]/65536,bed=p[i]*.3
  p[i]=call+bed;right[i]=call+bed*.3
 }
}
await c.resume();const s=c.createBufferSource();s.buffer=b;s.loop=true;s.connect(c.destination);s.start(c.currentTime+.25,(Date.now()/1000%40+.25+${req.url === "/a" ? 0 : 0.75})%40)}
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
    "--disable-dev-shm-usage",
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
  async function connect(name) {
    const p = await c.newPage();
    await p.goto("http://127.0.0.1:" + server.address().port + "/" + name);
    await p.click("button");
    await sleep(400);
    key("alt+shift+u");
    await sleep(750);
    console.log(c.pages().map((p) => p.url()));
    const popup = c.pages().find((p) => p.url() === base);
    if (popup) await popup.click("[data-key=add]");
    else {
      key("Tab");
      key("Tab");
      key("Tab");
      key("Return");
    }
    await sleep(1300);
    console.log((await panel.innerText("main")).slice(0, 400));
    key("Escape");
    return p;
  }
  if (process.env.AUDIT) {
    const { audit } = await import("./appearance.mjs");
    await audit({ c, panel, base, connect });
  } else {
    for (const name of ["a", "b"]) await connect(name);
    await panel.bringToFront();
    await panel.screenshot({ path: "assets/acquire.png" });
    if (visual) await panel.selectOption("#mode", "video");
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
      path: visual ? "assets/visual.png" : "assets/console.png",
    });
    console.log((await panel.innerText("main")).slice(0, 600));
    assert.equal(await panel.locator("article").count(), 2);

    const diag = async () =>
      JSON.parse(await panel.locator("#diag").textContent());

    console.log(JSON.stringify(locked));
    assert(
      visual
        ? Math.abs(locked.channels[1].applied - 800) <= 200
        : Math.abs(locked.channels[1].applied - 750) < 100,
    );
    assert(locked.outPeak > 0);
    if (speech) assert.equal(locked.channels[1].audio.method, "side");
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
    if (!visual) {
      const popupPage = await c.newPage();
      await popupPage.setViewportSize({ width: 404, height: 600 });
      await popupPage.goto(base);
      await popupPage.locator("article").last().waitFor();
      await sleep(320);
      assert.equal(await popupPage.inputValue("#route"), "replace");
      await popupPage.screenshot({ path: "assets/popup.png", fullPage: true });
      const control = popupPage.locator(".ruler");
      const input = popupPage.locator(".adjust input");
      await popupPage.locator("[data-key=auto]").click();
      await popupPage.getByText("Manual", { exact: true }).waitFor();
      async function expectDelay(ms) {
        await panel.waitForFunction(
          (v) =>
            JSON.parse(document.querySelector("#diag").textContent).channels[1]
              .applied === v,
          ms,
          { timeout: 4000 },
        );
      }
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
      await popupPage.selectOption("#language", "1");
      await popupPage.getByText("控制台").waitFor();
      await popupPage.selectOption("#language", "2");
      await popupPage.getByText("コンソール").waitFor();
      await popupPage.close();
      await panel.bringToFront();
    }
    const aux = panel.locator("article").last();
    await aux.locator("[data-key=auto]").click();
    await aux.locator("[data-key=trim]").fill("310");
    await aux.locator("[data-key=trim]").press("Tab");
    await sleep(800);
    await panel.screenshot({ path: "assets/manual.png" });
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
} finally {
  await c.close();
  server.close();
}
