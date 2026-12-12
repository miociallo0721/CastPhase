import { tokens } from "../design/tokens.mjs";
const palette = tokens("signature", "dark");
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const b = await chromium.launch();
for (const [name, width, height] of [
  ["social", 1280, 640],
  ["marquee", 1400, 560],
  ["tile", 440, 280],
]) {
  const p = await b.newPage({ viewport: { width, height } });
  const small = width === 440;
  await p.setContent(
    `<style>body{margin:0;background:${palette.background};color:${palette.foreground};font-family:Arial,sans-serif;display:flex;align-items:center;height:100vh;padding:0 6vw}svg{width:${small ? 64 : 100}px;height:auto}h1{font-size:${small ? 48 : 74}px;letter-spacing:-.05em;margin:10px 0}span{color:${palette.accent};font-size:${small ? 19 : 30}px;line-height:1.4}img{position:absolute;left:45%;width:65%;top:18%;border:1px solid ${palette.border};border-radius:16px}</style><div>${readFileSync("assets/logo.svg")}<h1>CastPhase</h1><span>Your screen. Your commentary.<br><span style="color:${palette.secondary}">In sync.</span></span></div>${small ? "" : '<img src="data:image/png;base64,' + readFileSync("assets/console.png").toString("base64") + '">'}`,
  );
  await p.screenshot({ path: "assets/" + name + ".png" });
}
await b.close();
