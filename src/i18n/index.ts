/**
 * Source-level internationalization for Longform.
 *
 * Dictionary keys are the original English UI strings (or interpolation
 * templates with `{placeholders}`). The active language follows Obsidian's
 * interface language; unsupported locales fall back to English, the source
 * language of this plugin. Missing translations always fall back to English.
 *
 * Svelte components use `$tr("...")` for reactive lookups. Plain TypeScript
 * uses `t("...")` for one-off lookups, and `tData("...")` for labels that are
 * written into user content.
 */
import { derived, get, writable, type Readable, type Writable } from "svelte/store";
import { getDictionary, SUPPORTED_LANGUAGES, type LangCode } from "./locales";

export type LangMode = LangCode;
export { SUPPORTED_LANGUAGES, type LangCode };

/** Active language, initialized from Obsidian when the plugin loads. */
export const languageMode: Writable<LangMode> = writable<LangMode>("en");

/**
 * Resolve a locale string (e.g. "zh-CN", "fr") to a supported language.
 * Unknown locales use English. Adding a language only requires registering a
 * dictionary in `./locales`; this function needs no change.
 */
export function resolveLocale(locale: string): LangMode {
  const primary = (locale || "").toLowerCase().replace(/_/g, "-").split("-")[0];
  return (SUPPORTED_LANGUAGES as string[]).indexOf(primary) >= 0
    ? (primary as LangMode)
    : "en";
}

/**
 * Resolve Obsidian's interface language to a supported mode.
 * Obsidian reports its locale through moment; i18next and the browser locale
 * are used as fallbacks.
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
  return resolveLocale(locale);
}

/** Call on plugin load. */
export function initLanguageMode(): void {
  languageMode.set(detectLanguage());
}

/** Collapse whitespace so multiline source strings can match single-line keys. */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

interface DynamicPattern {
  re: RegExp;
  template: string;
  params: (m: RegExpMatchArray, lang: LangMode) => Record<string, string>;
}

/**
 * Pattern-based translations for runtime text. Each pattern has one template
 * key; translations live in the language dictionaries, so a new language does
 * not need new code here.
 */
const DYNAMIC_PATTERNS: DynamicPattern[] = [
  {
    re: /^Delete (.+)\?$/,
    template: "Delete {name}?",
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^Rename "(.+)"$/,
    template: 'Rename "{name}"',
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^Delete "(.+)"$/,
    template: 'Delete "{name}"',
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^New Draft of (.+)$/,
    template: "New Draft of {name}",
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^Longform has found (\d+) new files? in your scenes folder\.$/,
    template: "Longform has found {count} new files in your scenes folder.",
    params: (m) => ({ count: m[1] }),
  },
  {
    re: /^Will run (\d+) steps?\.$/,
    template: "Will run {count} steps.",
    params: (m) => ({ count: m[1] }),
  },
  {
    re: /^(\d+) words written across all projects$/,
    template: "{count} words written across all projects",
    params: (m) => ({ count: m[1] }),
  },
  {
    re: /^Step (\d+)\/(\d+) \((.+)\)$/,
    template: "Step {current}/{total} ({name})",
    params: (m, lang) => ({
      current: m[1],
      total: m[2],
      name: translate(m[3], lang),
    }),
  },
  {
    re: /^Loaded (\d+) steps?:$/,
    template: "Loaded {count} steps:",
    params: (m) => ({ count: m[1] }),
  },
  {
    re: /^(.+) — See dev console for more details\.$/,
    template: "{name} — See dev console for more details.",
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^Backed up to (.+)$/,
    template: "Backed up to {path}",
    params: (m) => ({ path: m[1] }),
  },
  {
    re: /^Workflow exported to (.+)$/,
    template: "Workflow exported to {path}",
    params: (m) => ({ path: m[1] }),
  },
  {
    re: /^Imported workflow "(.+)"$/,
    template: 'Imported workflow "{name}"',
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^Added template "(.+)"$/,
    template: 'Added template "{name}"',
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^Restored workflow "(.+)"$/,
    template: 'Restored workflow "{name}"',
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^Move to: (.+)$/,
    template: "Move to: {name}",
    params: (m) => ({ name: m[1] }),
  },
  {
    re: /^Cannot add step: (.+)$/,
    template: "Cannot add step: {name}",
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^Cannot move step here: (.+)$/,
    template: "Cannot move step here: {name}",
    params: (m, lang) => ({ name: translate(m[1], lang) }),
  },
  {
    re: /^Stats exported to (.+)$/,
    template: "Stats exported to {path}",
    params: (m) => ({ path: m[1] }),
  },
  {
    re: /^Export failed: (.+)$/,
    template: "Export failed: {detail}",
    params: (m) => ({ detail: m[1] }),
  },
  {
    re: /^Import failed: (.+)$/,
    template: "Import failed: {detail}",
    params: (m) => ({ detail: m[1] }),
  },
];

function interpolate(template: string, params: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? params[name] : match
  );
}

/**
 * Translate a UI string. Leading and trailing whitespace is preserved.
 * English mode returns the source text unchanged; any missing translation
 * falls back to the English source text.
 */
export function translate(text: string, lang: LangMode): string {
  if (typeof text !== "string") return text;
  if (!text.trim()) return text;

  const lead = (text.match(/^\s*/) || [""])[0];
  const trail = (text.match(/\s*$/) || [""])[0];
  const key = normalize(text);
  const dict = getDictionary(lang);
  const lookup = (k: string): string | undefined =>
    Object.prototype.hasOwnProperty.call(dict, k) ? dict[k] : undefined;

  // Exact dictionary match. Empty translations are valid (e.g. "A" -> "").
  const exact = lookup(key);
  if (exact !== undefined && exact !== key) {
    return lead + exact + trail;
  }

  // Pattern-based matches use templates shared by all languages.
  for (const pattern of DYNAMIC_PATTERNS) {
    const m = key.match(pattern.re);
    if (!m) continue;
    if (lang === "en") return text;
    const template = lookup(pattern.template);
    if (template === undefined || template === pattern.template) return text;
    return lead + interpolate(template, pattern.params(m, lang)) + trail;
  }

  return text;
}

/** One-shot translation for TS code (commands, notices, settings). */
export function t(text: string): string {
  return translate(text, get(languageMode));
}

/**
 * Translate data-class labels (e.g. footnote labels written into notes).
 * Unlike t(), this always returns a single value in the active language, so
 * translation scaffolding never leaks into user content.
 */
export function tData(text: string): string {
  const dict = getDictionary(get(languageMode));
  return Object.prototype.hasOwnProperty.call(dict, text) ? dict[text] || text : text;
}

/** Reactive translation store for Svelte components: `{$tr("...")}`. */
export const tr: Readable<(text: string) => string> = derived(
  languageMode,
  ($mode) => (text: string) => translate(text, $mode)
);
