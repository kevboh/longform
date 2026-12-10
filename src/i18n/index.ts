/**
 * Longform 源码级 i18n 模块。
 *
 * - 词典以英文界面原文为 key（见 locales.ts）。
 * - 支持 5 种模式：auto / zh / en / zh-en / en-zh。
 * - Svelte 组件使用 `{$tr("...")}` 获得响应式翻译（语言切换即时刷新）。
 * - 普通 TS 代码使用 `t("...")` 读取当前语言的一次性翻译。
 */
import { derived, get, writable, type Readable, type Writable } from "svelte/store";
import { ZH } from "./locales";

export type LangMode = "auto" | "zh" | "en" | "zh-en" | "en-zh";

export const LANG_MODES: LangMode[] = ["auto", "zh", "en", "zh-en", "en-zh"];

export const LANG_LABELS: Record<LangMode, string> = {
  auto: "自动识别 / Auto",
  zh: "简体中文",
  en: "English",
  "zh-en": "中英双语 · 中文在前（中文 / English）",
  "en-zh": "中英双语 · English first（English / 中文）",
};

const VALID_MODES: LangMode[] = LANG_MODES;

/** 语言模式 store。由插件 onload 时从设置初始化。 */
export const languageMode: Writable<LangMode> = writable<LangMode>("auto");

function isValidMode(v: unknown): v is LangMode {
  return typeof v === "string" && VALID_MODES.indexOf(v as LangMode) >= 0;
}

/** 供插件启动时调用：从持久化设置载入语言模式。 */
export function initLanguageMode(saved: unknown): void {
  languageMode.set(isValidMode(saved) ? saved : "auto");
}

function detectSystemLang(): "zh" | "en" {
  // Obsidian 使用 window.moment.locale() 反映界面语言；回退到浏览器语言。
  const w = typeof window !== "undefined" ? (window as any) : null;
  if (w && w.moment && typeof w.moment.locale === "function") {
    const l = String(w.moment.locale()).split("-")[0].toLowerCase();
    if (l === "zh") return "zh";
    if (l === "en") return "en";
  }
  if (typeof navigator !== "undefined" && navigator.language) {
    const l = navigator.language.split("-")[0].toLowerCase();
    if (l === "zh") return "zh";
  }
  return "en";
}

function baseLang(mode: LangMode): "zh" | "en" {
  if (mode === "zh" || mode === "zh-en") return "zh";
  if (mode === "en" || mode === "en-zh") return "en";
  return detectSystemLang();
}

function isBilingual(mode: LangMode): boolean {
  return mode === "zh-en" || mode === "en-zh";
}

function bilingualValue(zh: string, en: string, mode: LangMode): string {
  if (zh !== en && zh && en) {
    return mode === "zh-en" ? `${zh} / ${en}` : `${en} / ${zh}`;
  }
  return mode === "en-zh" && zh ? zh : en || zh;
}

/** 归一化：折叠换行与多余空白，便于用多行源码字符串命中单行词典 key。 */
function normalize(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

interface DynamicRule {
  re: RegExp;
  zh: (m: RegExpMatchArray, mode: LangMode) => string;
  en: (m: RegExpMatchArray) => string;
}

/** 运行时动态文案（含数字/名称/步骤类型）的模式化翻译。 */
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

/** 核心翻译：接受原文（可含换行空白），按当前模式返回目标文本。 */
export function translate(text: string, mode: LangMode): string {
  if (typeof text !== "string") return text;
  if (!text.trim()) return text;

  const lead = (text.match(/^\s*/) || [""])[0];
  const trail = (text.match(/\s*$/) || [""])[0];
  const key = normalize(text);
  const base = baseLang(mode);
  const bilingual = isBilingual(mode);
  const pick = (k: string): string | undefined =>
    Object.prototype.hasOwnProperty.call(ZH, k) ? ZH[k] : undefined;
  const zhOf = (k: string): string | undefined =>
    pick(k) !== undefined ? pick(k) : pick(text.trim()) !== undefined ? pick(text.trim()) : pick(text);
  const enOf = (k: string): string => k;

  // 1) 精确词典命中（含多行归一化）
  //    注意：允许空字符串翻译（中文里去掉英文冠词，如 "A" -> ""）。
  const zhExact = zhOf(key);
  const hasEntry = zhExact !== undefined && zhExact !== key;
  if (hasEntry) {
    if (bilingual) {
      // 空翻译在双语模式下退化为仅英文，避免出现 " / A"。
      return zhExact === "" ? lead + enOf(key) + trail : lead + bilingualValue(zhExact, enOf(key), mode) + trail;
    }
    if (base === "zh") return lead + zhExact + trail;
    return text; // 英文模式直接保留原文
  }

  // 2) 动态规则
  for (const rule of DYNAMIC_RULES) {
    const m = key.match(rule.re);
    if (m) {
      const zhv = rule.zh(m, mode);
      const env = rule.en(m);
      const out = bilingual
        ? bilingualValue(zhv, env, mode)
        : base === "zh"
        ? zhv
        : env;
      return lead + out + trail;
    }
  }

  return text;
}

/** 非响应式一次性翻译（供 TS/命令/通知/设置页使用）。 */
export function t(text: string): string {
  return translate(text, get(languageMode));
}

/** 响应式翻译 store（供 Svelte 组件使用：`{$tr("...")}`）。 */
export const tr: Readable<(text: string) => string> = derived(
  languageMode,
  ($mode) => (text: string) => translate(text, $mode)
);
