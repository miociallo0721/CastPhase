import { chromium } from "playwright";
import { buildSync } from "esbuild";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const work = mkdtempSync(join(tmpdir(), "castphase-"));
const file = join(work, "clip.webm");
const browser = await chromium.launch({ args: ["--no-sandbox"] });
try {
  execFileSync("ffmpeg", [
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    "testsrc2=s=160x90:r=12",
    "-t",
    "40",
    "-c:v",
    "libvpx",
    "-deadline",
    "realtime",
    file,
  ]);
  const p = await browser.newPage();
  await p.goto("file://" + file);
  await p.addScriptTag({
    content: buildSync({
      entryPoints: ["src/native.ts"],
      bundle: true,
      write: false,
      globalName: "test",
    }).outputFiles[0].text,
  });
  const run = (action, seconds = 1) =>
    p.evaluate(
      ([a, s]) => window.test.controlPlayer(a, "case", s),
      [action, seconds],
    );
  const play = async () => {
    await p.evaluate(async () => {
      window.v = document.querySelector("video");
      v.muted = true;
      v.currentTime = 5;
      await v.play();
    });
    await p.waitForFunction(() => !v.seeking && v.readyState >= 2);
  };
  await play();
  assert.equal((await run("probe")).seekable, true);
  assert.equal((await run("seek", 100)).phase, "noDvr");
  assert.equal((await run("auto")).phase, "seek");
  await p.waitForTimeout(2500);
  assert.equal((await run("poll")).phase, "done");
  assert.equal((await run("auto", 0.25)).phase, "slow");
  assert.equal(await p.evaluate(() => v.playbackRate), 0.95);
  await run("cancel");
  assert.equal(await p.evaluate(() => v.playbackRate), 1);
  assert.equal((await run("auto", 100)).phase, "pause");
  assert(await p.evaluate(() => v.paused));
  await run("cancel");
  assert(!(await p.evaluate(() => v.paused)));
  assert.equal((await run("pause", 0.5)).phase, "pause");
  await p.waitForTimeout(3000);
  assert.equal((await run("poll")).phase, "done");
  await run("seek", 1);
  await p.waitForTimeout(400);
  await p.evaluate(() => (v.currentTime += 1.2));
  await p.waitForTimeout(2100);
  assert.equal((await run("poll")).phase, "caught");
  await p.evaluate(() => v.pause());
  assert.equal((await run("probe")).phase, "missing");
  console.log("PLAYER PASS", browser.version());
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
