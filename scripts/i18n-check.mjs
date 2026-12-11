#!/usr/bin/env node
/**
 * Standalone i18n consistency audit (not part of the build):
 *   1. Collect all dictionary keys from locales.ts
 *   2. Collect literal t() / $tr() / tr() calls in source files
 *   3. Report missing keys (exit 1) and unused keys (informational only)
 *   4. Report step name/description strings that are not in the dictionary
 *
 * Usage: npm run i18n:check
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const sourceFiles = walk(src).filter(
  (f) => f.endsWith(".ts") || f.endsWith(".svelte")
);

const localesPath = path.join(src, "i18n/locales.ts");
const locales = fs.readFileSync(localesPath, "utf8");
const dictionaryKeys = new Set(
  [...locales.matchAll(/^\s*"((?:[^"\\]|\\.)*)"\s*:/gm)].map((m) =>
    m[1].replace(/\\"/g, '"').replace(/\\n/g, "\n")
  )
);

// Dynamic rules are covered by literal calls; skip template strings with ${}.
const used = new Map();
for (const file of sourceFiles) {
  const content = fs.readFileSync(file, "utf8");
  for (const m of content.matchAll(/\b(?:t|\$tr|tr)\(\s*(["`])([^"`]+?)\1/g)) {
    const key = m[2];
    if (key.includes("${")) continue;
    if (!used.has(key)) used.set(key, []);
    used.get(key).push(path.relative(root, file));
  }
}

// Compile step name / description literals (these must go through $tr).
const stepStringKeys = [];
for (const file of sourceFiles.filter((f) => /steps\/.*\.ts$/.test(f))) {
  const content = fs.readFileSync(file, "utf8");
  for (const m of content.matchAll(/\b(?:name|description):\s*\n?\s*"([^"]+)"/g)) {
    stepStringKeys.push({ key: m[1], file: path.relative(root, file) });
  }
}

const missing = [...used.keys()]
  .filter((k) => !dictionaryKeys.has(k) && k !== "...")
  .sort();
const missingStepStrings = stepStringKeys.filter(
  ({ key }) => !dictionaryKeys.has(key)
);

if (missing.length || missingStepStrings.length) {
  console.error("i18n:check — missing dictionary keys:");
  for (const key of missing) {
    console.error(`  ${JSON.stringify(key)}  (${used.get(key).join(", ")})`);
  }
  for (const { key, file } of missingStepStrings) {
    console.error(`  ${JSON.stringify(key)}  (${file})`);
  }
  process.exit(1);
}

const unused = [...dictionaryKeys].filter((k) => !used.has(k) && k.length > 2);
console.log(
  `i18n:check OK — ${dictionaryKeys.size} dictionary keys, ${used.size} literal calls, 0 missing.`
);
if (unused.length) {
  console.log(`  ${unused.length} keys not used literally (dynamic rules / step metadata):`);
  console.log("   " + unused.slice(0, 12).map((k) => JSON.stringify(k)).join(", ") + (unused.length > 12 ? " …" : ""));
}
