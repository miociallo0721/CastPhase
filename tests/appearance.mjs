import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

export async function audit({ c, panel, base, connect }) {
  const out = process.env.AUDIT_DIR || "artifacts/appearance";
  mkdirSync(out, { recursive: true });
  const popup = await c.newPage();
  await popup.setViewportSize({ width: 404, height: 600 });
  await popup.goto(base);
  const pages = [panel, popup];
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const snapshot = async (page, name) => {
    const prefix = page === panel ? "console" : "popup";
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      prefix + " overflow",
    );
    await page.screenshot({
      path: out + "/" + name + "-" + prefix + ".png",
      fullPage: true,
    });
  };
  const choice = (collection) =>
    panel.locator('input[value="' + collection + '"]');
  const diag = async () =>
    JSON.parse(await panel.locator("#diag").textContent());
  async function sweep(state, count, tone) {
    for (const page of pages)
      await page.waitForFunction(
        (n) => document.querySelectorAll("article").length === n,
        count,
      );
    for (const collection of ["signature", "studio", "future"])
      for (const mode of ["dark", "light"]) {
        await panel.selectOption("#theme", mode);
        await choice(collection).check();
        for (const page of pages)
          await page.waitForSelector(
            "html[data-mode=" + mode + "][data-collection=" + collection + "]",
            { timeout: 3000 },
          );
        await sleep(260);
        if (tone)
          await Promise.all(
            pages.map((p) =>
              p
                .locator("[data-tone=" + tone + "]:visible")
                .first()
                .waitFor({ timeout: 24000 }),
            ),
          );
        if (state === "error")
          assert(await popup.locator("#error").innerText());
        if (state === "disconnected")
          for (const p of pages)
            await p.getByText("Source disconnected").waitFor({ timeout: 3000 });
        const name = collection + "-" + mode + "-" + state;
        await Promise.all(pages.map((p) => snapshot(p, name)));
        console.log(name);
      }
  }
  assert.equal(await popup.inputValue("#theme"), "system");
  assert(await choice("signature").isChecked());
  for (const colorScheme of ["dark", "light"]) {
    await popup.emulateMedia({ colorScheme });
    await popup.waitForSelector("html[data-mode=" + colorScheme + "]");
  }
  await panel.evaluate(() => (localStorage.theme = "dark"));
  await panel.reload();
  assert.equal(await panel.inputValue("#theme"), "dark");
  await choice("signature").focus();
  await panel.keyboard.press("ArrowRight");
  assert(await choice("studio").isChecked());
  await popup.reload();
  assert(await popup.locator("input[value=studio]").isChecked());
  await panel.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await panel
      .locator("body")
      .evaluate((x) => getComputedStyle(x).transitionDuration),
    "0s",
  );
  await panel.emulateMedia({ reducedMotion: "no-preference" });
  await panel.waitForSelector("html.ready");
  assert.equal(
    await panel
      .locator("body")
      .evaluate((x) => getComputedStyle(x).transitionDuration.split(",")[0]),
    "0.22s",
  );
  const session = () =>
    panel.evaluate(async () => {
      const d = await chrome.runtime.sendMessage({ to: "host", cmd: "get" });
      return d.session;
    });
  await sweep("idle", 0);
  await connect("a");
  await sweep("single", 1);
  // The same extension page cannot capture itself. Exercise the actual error path.
  await popup.bringToFront();
  await popup.locator("[data-key=add]").click();
  await popup.locator("#error:not(:empty)").waitFor({ timeout: 5000 });
  await sweep("error", 1);
  await popup.reload();
  const second = await connect("b");
  await panel.selectOption("#mode", "video");
  // Capture a real no-motion acquisition state without requesting video tracks.
  await sweep("analyzing", 2, "analysis");
  await panel.selectOption("#mode", "audio");
  await sweep("locked", 2, "success").catch(async (error) => {
    console.error(await diag());
    throw error;
  });
  const before = await diag();
  const id = await session();
  assert(id);
  await popup.click("#expand");
  await popup.click(".fine summary");
  const trim = popup.locator("[data-key=trim]");
  await trim.focus();
  await popup.evaluate(() => {
    window.retained = document.activeElement;
  });
  await panel.selectOption("#theme", "dark");
  await popup.waitForSelector("html[data-mode=dark]");
  assert(
    await popup.evaluate(() => window.retained === document.activeElement),
  );
  await popup.click("#back");
  const aux = panel.locator("article").last();
  await aux.locator("[data-key=auto]").click();
  const delay = aux.locator("[data-key=trim]");
  async function change(ms) {
    await delay.fill(String(ms));
    await delay.press("Tab");
  }
  await change(310);
  await sweep("manual", 2, "neutral");
  assert.equal((await diag()).channels[1].applied, 310);
  await change(180000);
  await sweep("buffering", 2, "warning");
  await change(310);
  // The toolbar popup is not exposed as a Playwright page on Linux.
  // Walk the real tab order on its home page twin.
  await popup.bringToFront();
  await popup.focus("header [data-key=console]");
  let steps = 1;
  while (
    !(await popup.evaluate(() =>
      document.activeElement?.matches("[data-key=add]"),
    ))
  ) {
    assert(++steps < 20, "Keyboard cannot reach Add source");
    await popup.keyboard.press("Tab");
  }
  console.log("Keyboard steps to add", steps);
  const third = await connect("c", steps);
  await sweep("multi", 3);
  await panel.click("[data-key=save]");
  await panel.click("[data-key=load]");
  const dialog = panel.locator("dialog[open]");
  await dialog.waitFor();
  const assignments = dialog.locator("label select");
  assert.equal(await assignments.count(), 3);
  assert(await dialog.locator("button").first().isDisabled());
  await assignments.nth(1).selectOption({ index: 2 });
  await assignments.nth(2).selectOption({ index: 2 });
  assert(await dialog.locator("button").first().isDisabled());
  await assignments.nth(2).selectOption({ index: 3 });
  assert(await dialog.locator("button").first().isEnabled());
  await panel.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  const after = await diag();
  assert(after.channels[1].available > before.channels[1].available);
  assert.equal(after.channels[1].applied, 310);
  assert.equal(after.context, "running");
  assert(after.outPeak > 0);
  assert.equal(await session(), id);
  const client = await c.newCDPSession(panel);
  for (const collection of ["signature", "studio", "future"])
    for (const mode of ["dark", "light"]) {
      await panel.selectOption("#theme", mode);
      await choice(collection).check();
      await sleep(260);
      for (const type of ["deuteranopia", "protanopia", "tritanopia"]) {
        await client.send("Emulation.setEmulatedVisionDeficiency", { type });
        await snapshot(panel, collection + "-" + mode + "-" + type);
      }
      await client.send("Emulation.setEmulatedVisionDeficiency", {
        type: "none",
      });
    }
  await third.close();
  await sweep("disconnected", 2);
  await second.close();
  await panel.locator("[data-key=stop]").click();
  await panel.waitForFunction(() => !document.querySelector("article"));
  console.log(
    "APPEARANCE PASS",
    before.channels[1].available,
    after.channels[1].available,
  );
}
