#!/usr/bin/env node
/**
 * Standalone i18n coverage report (never part of the build):
 *   1. Collect literal t() / $tr() / tr() / tData() keys from source files
 *   2. Collect dynamic interpolation templates from src/i18n/index.ts
 *   3. Collect compile step name / description literals
 *   4. Report per-locale coverage and missing translations as WARNINGS only
 *
 * Usage: npm run i18n:check [-- --locale zh]
 * Missing translations never fail this script; the English source text is
 * always a valid fallback.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const localesDir = path.join(src, "i18n/locales");
const registryPath = path.join(localesDir, "index.ts");

const args = process.argv.slice(2);
let requestedLocale = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--locale" && args[i + 1]) {
    requestedLocale = args[++i];
  } else {
    console.error(`Unknown argument: ${args[i]}`);
    console.error("Usage: npm run i18n:check [-- --locale zh]");
    process.exit(1);
  }
}

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const sourceFiles = walk(src).filter(
  (f) => f.endsWith(".ts") || f.endsWith(".svelte")
);

const used = new Map();
for (const file of sourceFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const m of content.matchAll(/\b(?:t|tData|\$tr|tr)\(\s*(["`])([^"`]+?)\1/g)) {
    const key = m[2];
    if (key.includes("${")) continue;
    if (!used.has(key)) used.set(key, []);
    used.get(key).push(path.relative(root, file));
  }
}

const templateKeys = new Set();
const i18nSource = fs.readFileSync(path.join(src, "i18n/index.ts"), "utf8");
for (const m of i18nSource.matchAll(/template:\s*(["'])(.*?)\1/g)) {
  templateKeys.add(m[2]);
}

const stepStringKeys = [];
for (const file of sourceFiles.filter((f) => /steps\/.*\.ts$/.test(f))) {
  const content = fs.readFileSync(file, "utf8");
  for (const m of content.matchAll(/\b(?:name|description):\s*\n?\s*"([^"]+)"/g)) {
    stepStringKeys.push({ key: m[1], file: path.relative(root, file) });
  }
}

const required = new Set([...used.keys(), ...templateKeys, ...stepStringKeys.map((s) => s.key)]);
required.delete("...");

const registry = fs.readFileSync(registryPath, "utf8");
const localeFiles = fs
  .readdirSync(localesDir)
  .filter((f) => f.endsWith(".ts") && f !== "index.ts")
  .map((f) => ({ code: f.replace(/\.ts$/, ""), file: path.join(localesDir, f) }));

if (requestedLocale && !localeFiles.some((l) => l.code === requestedLocale)) {
  console.error(`i18n:check — unknown locale: ${requestedLocale}`);
  process.exit(1);
}

console.log(
  `i18n:check — ${required.size} required keys (${used.size} literal calls, ${templateKeys.size} templates, ${stepStringKeys.length} step strings)`
);

let totalMissing = 0;
for (const { code, file } of localeFiles) {
  if (requestedLocale && code !== requestedLocale) continue;
  const content = fs.readFileSync(file, "utf8");
  const keys = new Set(
    [...content.matchAll(/^\s*"((?:[^"\\]|\\.)*)"\s*:/gm)].map((m) =>
      m[1].replace(/\\"/g, '"').replace(/\\n/g, "\n")
    )
  );
  // English is the source: its strings are the keys, so coverage is always 100%.
  const missing =
    code === "en" ? [] : [...required].filter((k) => !keys.has(k)).sort();
  const covered = required.size - missing.length;
  const pct = required.size ? Math.round((covered / required.size) * 100) : 100;
  const label = code === "en" ? " (source language)" : "";
  console.log(
    `  ${code}: ${covered}/${required.size} (${pct}%)${label} — ${keys.size} dictionary entries`
  );
  if (!registry.includes(`${code}:`)) {
    console.log(`  WARN ${code}: dictionary file is not registered in locales/index.ts`);
  }
  if (missing.length) {
    totalMissing += missing.length;
    console.log(`  WARN ${code}: ${missing.length} missing translation(s)`);
    for (const key of missing.slice(0, 15)) console.log(`    ${JSON.stringify(key)}`);
    if (missing.length > 15) console.log(`    … and ${missing.length - 15} more`);
  }
}

if (totalMissing) {
  console.log(
    `i18n:check completed with ${totalMissing} warning(s). Missing strings fall back to English; this does not fail the build.`
  );
} else {
  console.log("i18n:check OK — no missing translations in the selected locale(s).");
}
