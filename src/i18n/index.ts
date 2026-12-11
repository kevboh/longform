/**
 * Source-level internationalization for Longform.
 *
 * Dictionary keys are the original English UI strings (see locales.ts). The
 * active language follows Obsidian's interface language; unsupported locales
 * fall back to English, the source language of this plugin.
 *
 * Svelte components use `$tr("...")` for reactive lookups. Plain TypeScript
 * uses `t("...")` for one-off lookups.
 */
import { derived, get, writable, type Readable, type Writable } from "svelte/store";
import { ZH } from "./locales";

export type LangMode = "zh" | "en";

/** Active language, initialized from Obsidian when the plugin loads. */
export const languageMode: Writable<LangMode> = writable<LangMode>("en");

/**
 * Resolve Obsidian's interface language to a supported mode.
 *
 * Obsidian reports its locale through moment; i18next and the browser locale
 * are used as fallbacks. Unknown locales use English: all source strings are
 * already English, and persisting a separate choice would let Longform drift
 * away from the language Obsidian is actually using.
 */
export function detectLanguage(): LangMode {
  let locale = "";
  if (typeof window !== "undefined") {
    const w = window as any;
    if (w.moment && typeof w.moment.locale === "function") {
      locale = String(w.moment.locale());
    } else if (w.i18next && typeof w.i18next.language === "string") {
      locale = w.i18next.language;
    }
  }
  if (!locale && typeof navigator !== "undefined" && navigator.language) {
    locale = navigator.language;
  }
  const primary = locale.toLowerCase().replace(/_/g, "-").split("-")[0];
  return primary === "zh" ? "zh" : "en";
}

/** Call on plugin load. */
export function initLanguageMode(): void {
  languageMode.set(detectLanguage());
}

/** Collapse whitespace so multiline source strings can match single-line keys. */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

interface DynamicRule {
  re: RegExp;
  zh: (m: RegExpMatchArray, mode: LangMode) => string;
  en: (m: RegExpMatchArray) => string;
}

/** Pattern-based translations for runtime text (counts, names, step types). */
const DYNAMIC_RULES: DynamicRule[] = [
  {
    re: /^Delete (.+)\?$/,
    zh: (m, mode) => `删除「${translate(m[1], mode)}」？`,
    en: (m) => `Delete ${m[1]}?`,
  },
  {
    re: /^Rename "(.+)"$/,
    zh: (m, mode) => `重命名「${translate(m[1], mode)}」`,
    en: (m) => `Rename "${m[1]}"`,
  },
  {
    re: /^Delete "(.+)"$/,
    zh: (m, mode) => `删除「${translate(m[1], mode)}」`,
    en: (m) => `Delete "${m[1]}"`,
  },
  {
    re: /^New Draft of (.+)$/,
    zh: (m, mode) => `新建「${translate(m[1], mode)}」的草稿`,
    en: (m) => `New Draft of ${m[1]}`,
  },
  {
    re: /^Longform has found (\d+) new files? in your scenes folder\.$/,
    zh: (m) => `Longform 在场景文件夹中发现了 ${m[1]} 个新文件。`,
    en: (m) => `Longform has found ${m[1]} new file${m[1] === "1" ? "" : "s"} in your scenes folder.`,
  },
  {
    re: /^Will run (\d+) steps?\.$/,
    zh: (m) => `将执行 ${m[1]} 个步骤。`,
    en: (m) => `Will run ${m[1]} steps.`,
  },
  {
    re: /^(\d+) words written across all projects$/,
    zh: (m) => `所有项目共写了 ${m[1]} 字`,
    en: (m) => `${m[1]} words written across all projects`,
  },
  {
    re: /^Step (\d+)\/(\d+) \((.+)\)$/,
    zh: (m, mode) => `步骤 ${m[1]}/${m[2]}（${translate(m[3], mode)}）`,
    en: (m) => `Step ${m[1]}/${m[2]} (${m[3]})`,
  },
  {
    re: /^Loaded (\d+) steps?:$/,
    zh: (m) => `已加载 ${m[1]} 个步骤：`,
    en: (m) => `Loaded ${m[1]} step${m[1] === "1" ? "" : "s"}:`,
  },
  {
    re: /^(.+) — See dev console for more details\.$/,
    zh: (m, mode) => `${translate(m[1], mode)} — 查看开发者控制台了解更多详情。`,
    en: (m) => `${m[1]} — See dev console for more details.`,
  },
  {
    re: /^Backed up to (.+)$/,
    zh: (m) => `已备份到 ${m[1]}`,
    en: (m) => `Backed up to ${m[1]}`,
  },
  {
    re: /^Workflow exported to (.+)$/,
    zh: (m) => `工作流已导出到 ${m[1]}`,
    en: (m) => `Workflow exported to ${m[1]}`,
  },
  {
    re: /^Imported workflow "(.+)"$/,
    zh: (m, mode) => `已导入工作流「${translate(m[1], mode)}」`,
    en: (m) => `Imported workflow "${m[1]}"`,
  },
  {
    re: /^Added template "(.+)"$/,
    zh: (m, mode) => `已添加模板「${translate(m[1], mode)}」`,
    en: (m) => `Added template "${m[1]}"`,
  },
  {
    re: /^Restored workflow "(.+)"$/,
    zh: (m, mode) => `已恢复工作流「${translate(m[1], mode)}」`,
    en: (m) => `Restored workflow "${m[1]}"`,
  },
  {
    re: /^Move to: (.+)$/,
    zh: (m) => `移动到：${m[1]}`,
    en: (m) => `Move to: ${m[1]}`,
  },
  {
    re: /^Cannot add step: (.+)$/,
    zh: (m, mode) => `无法添加步骤：${translate(m[1], mode)}`,
    en: (m) => `Cannot add step: ${m[1]}`,
  },
  {
    re: /^Cannot move step here: (.+)$/,
    zh: (m, mode) => `无法将步骤移动到这里：${translate(m[1], mode)}`,
    en: (m) => `Cannot move step here: ${m[1]}`,
  },
  {
    re: /^Stats exported to (.+)$/,
    zh: (m) => `统计已导出到 ${m[1]}`,
    en: (m) => `Stats exported to ${m[1]}`,
  },
  {
    re: /^Export failed: (.+)$/,
    zh: (m) => `导出失败：${m[1]}`,
    en: (m) => `Export failed: ${m[1]}`,
  },
  {
    re: /^Import failed: (.+)$/,
    zh: (m) => `导入失败：${m[1]}`,
    en: (m) => `Import failed: ${m[1]}`,
  },
];

/**
 * Translate a UI string. Leading and trailing whitespace is preserved.
 * English mode returns the source text unchanged.
 */
export function translate(text: string, mode: LangMode): string {
  if (typeof text !== "string") return text;
  if (!text.trim()) return text;

  const lead = (text.match(/^\s*/) || [""])[0];
  const trail = (text.match(/\s*$/) || [""])[0];
  const key = normalize(text);
  const pick = (k: string): string | undefined =>
    Object.prototype.hasOwnProperty.call(ZH, k) ? ZH[k] : undefined;
  const zhOf = (k: string): string | undefined =>
    pick(k) !== undefined ? pick(k) : pick(text.trim()) !== undefined ? pick(text.trim()) : pick(text);

  // Exact dictionary match. Empty translations are valid (e.g. "A" -> "").
  const zhExact = zhOf(key);
  const hasEntry = zhExact !== undefined && zhExact !== key;
  if (hasEntry) {
    return mode === "zh" ? lead + zhExact + trail : text;
  }

  // Pattern-based matches.
  for (const rule of DYNAMIC_RULES) {
    const m = key.match(rule.re);
    if (m) {
      const out = mode === "zh" ? rule.zh(m, mode) : rule.en(m);
      return lead + out + trail;
    }
  }

  return text;
}

/** One-shot translation for TS code (commands, notices, settings). */
export function t(text: string): string {
  return translate(text, get(languageMode));
}

/** Reactive translation store for Svelte components: `{$tr("...")}`. */
export const tr: Readable<(text: string) => string> = derived(
  languageMode,
  ($mode) => (text: string) => translate(text, $mode)
);
