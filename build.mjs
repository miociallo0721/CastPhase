import { themeCSS } from "./design/tokens.mjs";
import { writeFileSync } from "node:fs";
import { build } from "esbuild";
import { cpSync, rmSync } from "node:fs";
import { execSync } from "node:child_process";
rmSync("dist", { recursive: true, force: true });
cpSync("public", "dist", { recursive: true });
writeFileSync("dist/tokens.css", themeCSS());
await build({
  entryPoints: [
    "background",
    "engine",
    "processor",
    "worker",
    "theme",
    "ui",
    "viewer",
  ].map((n) => "src/" + n + ".ts"),
  bundle: true,
  outdir: "dist",
  target: "chrome116",
});
execSync(
  "mkdir -p release && rm -f release/CastPhase.zip && cd dist && zip -qr ../release/CastPhase.zip .",
);
