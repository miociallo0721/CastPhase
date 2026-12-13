import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const zip = "release/CastPhase.zip";
const names = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" })
  .trim()
  .split("\n")
  .filter((x) => !x.endsWith("/"));
assert.deepEqual(
  names.sort(),
  readdirSync("dist", { recursive: true, withFileTypes: true })
    .filter((x) => x.isFile())
    .map(
      (f) =>
        f.parentPath.slice(5) + (f.parentPath === "dist" ? "" : "/") + f.name,
    )
    .sort(),
);
for (const file of names)
  assert.deepEqual(
    execFileSync("unzip", ["-p", zip, file]),
    readFileSync("dist/" + file),
  );
const manifest = JSON.parse(readFileSync("dist/manifest.json"));
assert.equal(
  manifest.version,
  JSON.parse(readFileSync("package.json")).version,
);
assert.equal(manifest.manifest_version, 3);
assert.deepEqual(
  readFileSync("dist/manifest.json"),
  readFileSync("public/manifest.json"),
);
console.log("Manifest and", names.length, "archive members verified");
