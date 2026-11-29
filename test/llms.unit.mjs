// /llms.txt is the map of this site for agents (https://llmstxt.org). These
// checks keep it in step with the site: all 27 patterns from patterns/all.js,
// every page it links, every /missing/ gap, every demo origin, and the Worker
// serving it as text.
//   node --test test/llms.unit.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import worker, { siteOrigins } from "../src/worker.js";
import { all } from "../sites/main/patterns/all.js";

const sites = new URL("../sites/", import.meta.url);
const llms = readFileSync(new URL("main/llms.txt", sites), "utf8");
const MAIN = "https://beyondthetab.dev";
const prod = { MAIN_HOST: "beyondthetab.dev", DEMO_SUFFIX: "" };

test("llms.txt has the llmstxt.org shape: one H1, a summary, H2 sections, an Optional section", () => {
  assert.match(llms, /^# Beyond the Tab\n\n> \S/);
  assert.equal(llms.match(/^# /gm).length, 1);
  for (const section of ["Agent skill", "Census and gaps", "Patterns", "Demo apps (each on its own origin)", "Hawser", "Optional"]) {
    assert.ok(llms.includes(`\n## ${section}\n`), `section "${section}"`);
  }
});

test("all 27 patterns are listed, each with its page", () => {
  assert.equal(all.length, 27);
  const missing = all.filter((p) => !llms.includes(`(${MAIN}/patterns/${p.id}/)`)).map((p) => p.id);
  assert.deepEqual(missing, [], "add these to sites/main/llms.txt under ## Patterns");
  assert.equal([...llms.matchAll(/\]\(https:\/\/beyondthetab\.dev\/patterns\/[a-z0-9-]+\/\)/g)].length, all.length, "no pattern twice, none that does not exist");
});

test("/SKILL.md, /census/ and /missing/ are indexed, with every gap on /missing/", () => {
  for (const path of ["/SKILL.md", "/skill/", "/census/", "/missing/"]) assert.ok(llms.includes(`(${MAIN}${path})`), path);
  const page = readFileSync(new URL("main/missing/index.html", sites), "utf8");
  const gaps = [...page.matchAll(/<h2[^>]*>\s*\d+\./g)].length;
  const linked = [...llms.matchAll(/beyondthetab\.dev\/missing\/#([a-z0-9-]+)/g)].map((m) => m[1]);
  assert.equal(linked.length, gaps, "one link per numbered gap");
  for (const id of linked) assert.match(page, new RegExp(`id="${id}"`), `/missing/#${id}`);
});

test("every page it links on the hub exists", () => {
  const links = [...llms.matchAll(/\]\(https:\/\/beyondthetab\.dev(\/[^)\s]*)\)/g)].map((m) => m[1].split("#")[0]);
  assert.ok(links.length > 40);
  for (const path of new Set(links)) {
    // Pattern pages have no file of their own: _page.html draws each one from all.js.
    const pattern = path.match(/^\/patterns\/([a-z0-9-]+)\/$/);
    if (pattern) { assert.ok(all.some((p) => p.id === pattern[1]), `${path} is not a pattern in all.js`); continue; }
    const file = path.endsWith("/") ? path + "index.html" : path;
    assert.ok(existsSync(new URL("main" + file, sites)) || existsSync(new URL("shared" + file, sites)), `${path} is linked from llms.txt but is not in sites/main or sites/shared`);
  }
});

test("every demo origin is listed, as the Worker names it", () => {
  const origins = siteOrigins(new URL(MAIN + "/"), prod);
  for (const [site, origin] of Object.entries(origins)) {
    if (site === "main") continue;
    assert.ok(llms.includes(`(${origin}/)`), `${site} at ${origin}`);
    assert.ok(existsSync(new URL(`${site}/index.html`, sites)), `sites/${site}/index.html`);
  }
});

test("the Worker serves /llms.txt from the hub as plain text", async () => {
  const env = { ...prod, ASSETS: { fetch: async (req) => {
    const file = new URL(new URL(req.url).pathname.slice(1), sites);
    return existsSync(file) ? new Response(readFileSync(file)) : new Response(null, { status: 404 });
  } } };
  const res = await worker.fetch(new Request(`${MAIN}/llms.txt`), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(await res.text(), llms);
});

test("the Hawser copy here is the pinned @paulkinlan/hawser release", async () => {
  const { checkHawser } = await import("../scripts/check-hawser.mjs");
  assert.deepEqual(await checkHawser(), []);
});
