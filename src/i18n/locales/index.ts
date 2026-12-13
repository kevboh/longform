/**
 * Language registry.
 *
 * To add a language:
 *   1. Create locales/<code>.ts exporting a Record<string, string>.
 *   2. Import it here and add it to DICTIONARIES.
 * That is the only code change needed; t(), $tr() and i18n:check pick it up.
 */
import { EN } from "./en";
import { ZH } from "./zh";

export const DICTIONARIES: Record<string, Record<string, string>> = {
  en: EN,
  zh: ZH,
};

export type LangCode = keyof typeof DICTIONARIES & string;

export const SUPPORTED_LANGUAGES = Object.keys(DICTIONARIES) as LangCode[];

export function getDictionary(lang: LangCode): Record<string, string> {
  return DICTIONARIES[lang];
}
