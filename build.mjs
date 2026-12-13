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
// Normalize metadata and store without compression so host zlib versions
// cannot change the release digest. The shipped files are small.
execSync(`
  set -eu
  export LC_ALL=C TZ=UTC
  mkdir -p release
  rm -f release/CastPhase.zip
  cd dist
  find . -type f -exec chmod 644 {} +
  find . -type f -exec touch -t 200001010000 {} +
  find . -type f | sort | zip -X -0 -q ../release/CastPhase.zip -@
`);
