#!/usr/bin/env node
// Keeps this repo's copy of Hawser identical to @paulkinlan/hawser.
//
// The canonical copy is the npm package @paulkinlan/hawser, whose source is
// packages/hawser/ in github.com/PaulKinlan/port-authority. sites/shared/
// hawser.js and hawser.d.ts here are byte-for-byte copies of a released
// version of it, pinned below by SHA-256, with the exact public API.
//
//   node scripts/check-hawser.mjs                       exit 1 if the copy has drifted (npm test runs this)
//   node scripts/check-hawser.mjs --canonical <dir>     also compare byte-for-byte with a checkout of
//                                                       packages/hawser, e.g. ../port-authority/packages/hawser
//   node scripts/check-hawser.mjs --remote              also compare with packages/hawser on port-authority's main branch
//
// To take a new version: copy hawser.js and hawser.d.ts from packages/hawser,
// run `node scripts/check-hawser.mjs --print` in port-authority, and update
// CANONICAL below. Do not edit the copies here: change the package instead.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, resolve } from "node:path";

export const CANONICAL = {
  package: "@paulkinlan/hawser",
  version: "0.1.0",
  source: "https://github.com/PaulKinlan/port-authority/tree/main/packages/hawser",
  files: {
    "hawser.js": "be1ef5b668bc08e64b477d584237be88752a20f6272f167a6c02748085d179df",
    "hawser.d.ts": "57d292fa12da96cb26ad9105655bbb5e4bead36f7bec06a7a2fcbdc83052684c",
  },
  exports: ["LinkClosedError", "accept", "closed", "connect", "expose", "give", "isRemote", "offer", "port", "share", "transfer", "wrap"],
};
const RAW = "https://raw.githubusercontent.com/PaulKinlan/port-authority/main/packages/hawser/";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shared = join(root, "sites/shared");
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Returns a list of problems; empty when the copy matches the pinned canonical release. */
export async function checkHawser({ canonicalDir, remote = false } = {}) {
  const problems = [];
  const local = Object.fromEntries(Object.keys(CANONICAL.files).map((name) => [name, readFileSync(join(shared, name))]));

  // 1. Byte-identical to the pinned release.
  for (const [name, expected] of Object.entries(CANONICAL.files)) {
    const actual = sha256(local[name]);
    if (actual !== expected) problems.push(`sites/shared/${name} has drifted from ${CANONICAL.package}@${CANONICAL.version} (sha256 ${actual}, expected ${expected}). Copy it from ${CANONICAL.source} instead of editing it here`);
  }

  // 2. Exactly the public API, at runtime and in the declarations.
  const runtime = Object.keys(await import(pathToFileURL(join(shared, "hawser.js")).href)).sort();
  if (runtime.join() !== CANONICAL.exports.join()) problems.push(`hawser.js exports [${runtime}], expected [${CANONICAL.exports}]`);
  const declared = [...new Set([...local["hawser.d.ts"].toString("utf8").matchAll(/^export (?:declare )?(?:function|class|const|let) (\w+)/gm)].map((m) => m[1]))].sort();
  if (declared.join() !== CANONICAL.exports.join()) problems.push(`hawser.d.ts declares [${declared}], expected [${CANONICAL.exports}]`);

  // 3. The header names where it comes from.
  if (!local["hawser.js"].toString("utf8").slice(0, 600).includes("@paulkinlan/hawser")) problems.push("hawser.js no longer names @paulkinlan/hawser as its canonical source in its header");

  // 4. Optionally, the current canonical source itself.
  const compare = (name, bytes, where) => {
    if (!Buffer.from(bytes).equals(local[name])) problems.push(`sites/shared/${name} differs from ${where}/${name}: take the new version and update CANONICAL in scripts/check-hawser.mjs`);
  };
  if (canonicalDir) {
    const pkg = JSON.parse(readFileSync(join(canonicalDir, "package.json"), "utf8"));
    if (pkg.name !== CANONICAL.package) problems.push(`${canonicalDir} is ${pkg.name}, not ${CANONICAL.package}`);
    for (const name of Object.keys(CANONICAL.files)) compare(name, readFileSync(join(canonicalDir, name)), canonicalDir);
  }
  if (remote) {
    for (const name of Object.keys(CANONICAL.files)) {
      const res = await fetch(RAW + name);
      if (!res.ok) { problems.push(`could not fetch ${RAW + name}: HTTP ${res.status}`); continue; }
      compare(name, new Uint8Array(await res.arrayBuffer()), RAW.replace(/\/$/, ""));
    }
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const at = argv.indexOf("--canonical");
  const canonicalDir = at >= 0 ? resolve(argv[at + 1] || "") : undefined;
  const problems = await checkHawser({ canonicalDir, remote: argv.includes("--remote") });
  if (problems.length) {
    console.error("check-hawser: " + problems.length + " problem(s)\n  - " + problems.join("\n  - "));
    process.exit(1);
  }
  const extra = [canonicalDir && `identical to ${canonicalDir}`, argv.includes("--remote") && "identical to port-authority main"].filter(Boolean);
  console.log(`check-hawser: ok. sites/shared/hawser.{js,d.ts} match ${CANONICAL.package}@${CANONICAL.version}, ${CANONICAL.exports.length} exports${extra.length ? ", " + extra.join(", ") : ""}`);
}
