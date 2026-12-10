#!/usr/bin/env node
/**
 * i18n 一致性审计：
 *   1. 收集 locales.ts 中的所有词典 key
 *   2. 收集源码中 t() / $tr() / tr() 的字面量调用
 *   3. 报告缺失 key（构建失败）与未使用 key（仅提示）
 *   4. 报告编译步骤 name/description、工作流模板 description 中未进词典的文案
 *
 * 用法：npm run i18n:check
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

// 动态规则只需检查字面量调用，模板字符串（含 ${}）跳过。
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

// 编译步骤的 name / description 字面量（必须通过 $tr 翻译）。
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
