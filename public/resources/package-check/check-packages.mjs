#!/usr/bin/env node
// فحص المكتبات · GAOBA AI (@a_gaoba)
// Checks every package your project asks for: does it exist, how old is it, who owns it, how many people use it.
//
//   node check-packages.mjs                 checks package.json / requirements.txt in this folder
//   node check-packages.mjs path/to/project
//   node check-packages.mjs --npm name      checks one npm package before you install it
//   node check-packages.mjs --pip name      checks one Python package before you install it
//   --json   prints the result as JSON
//
// No installs, no dependencies, changes nothing. It sends package names only, to registry.npmjs.org, api.npmjs.org
// and pypi.org. Needs Node 18 or newer. Exit code: 0 nothing red, 1 something red, 2 could not run.
import fs from "node:fs";
import path from "node:path";

const NEW_DAYS = 30, YOUNG_DAYS = 180, FEW_NPM = 500; // the limits: change them if you like
const REG = process.env.NPM_REGISTRY ?? "https://registry.npmjs.org", STATS = process.env.NPM_STATS ?? "https://api.npmjs.org", PYPI = process.env.PYPI ?? "https://pypi.org";

const days = (iso) => Math.floor((Date.now() - Date.parse(iso)) / 864e5);
const age = (d) => (d < 1 ? "اليوم" : d < 60 ? `${d} يوم` : d < 730 ? `${Math.floor(d / 30)} شهر` : `${Math.floor(d / 365)} سنة`);

/** GET JSON. null = 404. Anything else that fails throws, so a network problem is never reported as a missing package. */
async function get(url) {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { accept: "application/json" } });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (n === 2) throw e; await new Promise((s) => setTimeout(s, 600 * 2 ** n)); }
  }
}

/** Facts → level. red: stop. yellow: look at it yourself. ok: none of the warning signs. */
function judge(p) {
  const why = [];
  let level = "ok";
  const up = (l, w) => { why.push(w); if (l === "red" || level === "ok") level = l; };
  if (p.blocked) up("red", "الموقع وقّفها لأسباب أمنية");
  if (p.age !== null && p.age < NEW_DAYS) up("red", `عمرها ${age(p.age)} بس`);
  else if (p.age !== null && p.age < YOUNG_DAYS) up("yellow", `جديدة: عمرها ${age(p.age)}`);
  if (p.kind === "npm" && p.weekly !== null && p.weekly < FEW_NPM) up("yellow", `تحميلها قليل: ${p.weekly} في الأسبوع`);
  if (!p.repo) up("yellow", "ما لها رابط كود مصدري");
  if (p.age === null) up("yellow", "ما قدرنا نعرف عمرها");
  return { ...p, level, why };
}

async function npm(name) {
  const j = await get(`${REG}/${name.replace("/", "%2F")}`);
  if (!j || !j.time?.created) return missing(name, "npm");
  const repo = typeof j.repository === "string" ? j.repository : j.repository?.url ?? "";
  const blocked = /security-holder/.test(repo) || /security holding package/i.test(j.description ?? "");
  // `created` restarts when npm takes a name back, so the oldest publish date counts, except for a blocked name.
  const born = Object.entries(j.time).filter(([k]) => k !== "modified").map(([, v]) => v).sort()[0];
  const w = await get(`${STATS}/downloads/point/last-week/${name}`).catch(() => null);
  return judge({ name, kind: "npm", exists: true, blocked, created: born, age: days(born), owners: (j.maintainers ?? []).map((m) => m.name ?? m), weekly: w?.downloads ?? null, repo: repo.replace(/^git\+|\.git$/g, ""), page: `https://www.npmjs.com/package/${name}` });
}

async function pip(name) {
  const j = await get(`${PYPI}/pypi/${name}/json`);
  if (!j) return missing(name, "pip");
  const born = Object.values(j.releases ?? {}).flat().map((f) => f.upload_time_iso_8601).filter(Boolean).sort()[0] ?? null;
  const urls = Object.values(j.info.project_urls ?? {}).concat(j.info.home_page || []);
  const owners = (j.ownership?.roles ?? []).map((r) => r.user);
  return judge({ name, kind: "pip", exists: true, blocked: false, created: born, age: born ? days(born) : null, owners: owners.length ? owners : [j.info.author || j.info.author_email || ""].filter(Boolean), weekly: null, repo: urls.find((u) => /github|gitlab|bitbucket|codeberg/.test(u)) ?? "", page: `https://pypi.org/project/${name}/` });
}
const missing = (name, kind) => {
  const scoped = kind === "npm" && name.startsWith("@"); // a company's private package also looks missing from outside
  return { name, kind, exists: false, level: scoped ? "yellow" : "red", why: [scoped ? "مش موجودة في npm العام. لو هي مكتبة خاصة بشركتك، عادي. غير كذا، لا تنزّلها" : "مش موجودة، لا تنزّلها"], owners: [], page: "" };
};

// ── what the project asks for ──
function fromPackageJson(file) {
  const j = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  const out = new Map(), skipped = [];
  for (const k of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"])
    for (const [n, v] of Object.entries(j[k] ?? {})) {
      const alias = /^npm:(@?[^@]+)/.exec(v);
      if (alias) out.set(alias[1], 1);
      else if (/^(file|link|workspace|portal|git|git\+\w+|github|https?):|^[\w.-]+\/[\w.-]+(#|$)/.test(v)) skipped.push(n); // not from npm
      else out.set(n, 1);
    }
  return { names: [...out.keys()], skipped };
}
function fromRequirements(file) {
  const names = new Set(), skipped = [];
  for (const raw of fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const l = raw.replace(/(^|\s)#.*$/, "").trim();
    if (!l) continue;
    if (/^-|:\/\/|^\.{0,2}[/\\]/.test(l)) { skipped.push(l); continue; } // options, links, local paths
    const m = /^([A-Za-z0-9][A-Za-z0-9._-]*)/.exec(l);
    if (m) names.add(m[1]);
  }
  return { names: [...names], skipped };
}

const args = process.argv.slice(2), json = args.includes("--json"), rest = args.filter((a) => a !== "--json");
const jobs = [], skipped = [], files = [];
if (rest[0] === "--npm" || rest[0] === "--pip") {
  if (!rest[1]) { console.error(`اكتب اسم المكتبة: node check-packages.mjs ${rest[0]} name`); process.exit(2); }
  for (const n of rest.slice(1)) jobs.push([rest[0].slice(2), n]);
} else {
  const dir = path.resolve(rest[0] ?? ".");
  for (const [f, kind, read] of [["package.json", "npm", fromPackageJson], ["requirements.txt", "pip", fromRequirements]]) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) continue;
    files.push(f);
    try { const r = read(p); r.names.forEach((n) => jobs.push([kind, n])); skipped.push(...r.skipped); }
    catch (e) { console.error(`ما قدرت أقرأ ${f}: ${e.message}`); process.exit(2); }
  }
  if (!files.length) { console.error("ما لقيت package.json ولا requirements.txt في هذا المجلد."); process.exit(2); }
}

const results = new Array(jobs.length);
let next = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < jobs.length) {
    const i = next++, [kind, name] = jobs[i];
    try { results[i] = await (kind === "npm" ? npm(name) : pip(name)); }
    catch (e) { results[i] = { name, kind, exists: null, level: "unknown", why: [`ما قدرنا نفحصها (${e.message})`], owners: [], page: "" }; }
  }
}));

const order = { red: 0, unknown: 1, yellow: 2, ok: 3 };
results.sort((a, b) => order[a.level] - order[b.level] || a.name.localeCompare(b.name));
const count = (l) => results.filter((r) => r.level === l).length;
if (json) console.log(JSON.stringify({ files, skipped, results }, null, 2));
else {
  const c = process.stdout.isTTY && !process.env.NO_COLOR ? { red: "\x1b[31m", yellow: "\x1b[33m", unknown: "\x1b[35m", ok: "\x1b[32m", off: "\x1b[0m" } : { red: "", yellow: "", unknown: "", ok: "", off: "" };
  const label = { red: "✕ وقّف", yellow: "! شيّكها", unknown: "? ما انفحصت", ok: "✓" };
  for (const r of results) {
    if (r.level === "ok") continue;
    console.log(`\n${c[r.level]}${label[r.level]}${c.off}  ${r.name}  (${r.kind})`);
    for (const w of r.why) console.log(`   - ${w}`);
    if (r.owners.length) console.log(`   صاحبها: ${r.owners.slice(0, 3).join(", ")}`);
    if (r.page) console.log(`   ${r.page}`);
  }
  console.log(`\nفحصنا ${results.length}: ${count("red")} وقّف · ${count("yellow")} شيّكها · ${count("unknown")} ما انفحصت · ${count("ok")} ما عليها علامات خطر`);
  if (skipped.length) console.log(`تركنا ${skipped.length} مش من npm أو PyPI: ${skipped.slice(0, 5).join(", ")}`);
  console.log("«ما عليها علامات خطر» مش معناها آمنة مية بالمية. الأداة تفحص الاسم والعمر والصاحب، ما تقرأ الكود.");
}
process.exit(count("red") ? 1 : count("unknown") ? 2 : 0);
