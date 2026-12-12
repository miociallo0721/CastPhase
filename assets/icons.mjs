import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const b = await chromium.launch(),
  p = await b.newPage();
await p.setContent(
  "<style>body{margin:0}</style>" + readFileSync("assets/logo.svg"),
);
for (const n of [16, 32, 48, 128]) {
  await p.evaluate((n) => {
    for (const a of ["width", "height"])
      document.querySelector("svg").setAttribute(a, n);
  }, n);
  await p.screenshot({
    omitBackground: true,
    path: "public/" + n + ".png",
    clip: { x: 0, y: 0, width: n, height: n },
  });
}
await b.close();
