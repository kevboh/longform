import { afterEach, describe, expect, it } from "vitest";
import { get } from "svelte/store";
import {
  detectLanguage,
  initLanguageMode,
  languageMode,
  resolveLocale,
  SUPPORTED_LANGUAGES,
  t,
  tData,
  translate,
} from "src/i18n";

const globals = globalThis as any;
const originalWindow = globals.window;

afterEach(() => {
  if (originalWindow === undefined) delete globals.window;
  else globals.window = originalWindow;
  languageMode.set("en");
});

describe("i18n exact dictionary", () => {
  it("translates known UI strings in Chinese", () => {
    expect(translate("Compile", "zh")).toBe("编译");
    expect(translate("Rename", "zh")).toBe("重命名");
  });

  it("keeps English text in English mode", () => {
    expect(translate("Compile", "en")).toBe("Compile");
  });

  it("folds whitespace before lookup but preserves it in the output", () => {
    expect(translate("  Compile  ", "zh")).toBe("  编译  ");
  });
});

describe("i18n dynamic rules", () => {
  it("translates Rename/Delete with a quoted name", () => {
    expect(translate('Rename "Default Workflow"', "zh")).toBe(
      "重命名「默认工作流」"
    );
    expect(translate('Delete "My Workflow"', "zh")).toBe("删除「My Workflow」");
  });

  it("translates count-based notices", () => {
    expect(translate("Will run 3 steps.", "zh")).toBe("将执行 3 个步骤。");
    expect(translate("Loaded 2 steps:", "zh")).toBe("已加载 2 个步骤：");
  });

  it("translates workflow messages", () => {
    expect(translate('Imported workflow "Novel Chapters"', "zh")).toBe(
      "已导入工作流「小说分章」"
    );
    expect(translate("Move to: Draft B", "zh")).toBe("移动到：Draft B");
  });

  it("returns unknown text unchanged", () => {
    expect(translate("Some untranslated string 42", "zh")).toBe(
      "Some untranslated string 42"
    );
  });
});

describe("interpolation templates", () => {
  it("translates multi-placeholder messages", () => {
    expect(translate("Step 2/5 (Compile)", "zh")).toBe("步骤 2/5（编译）");
    expect(translate("Loaded 1 step:", "zh")).toBe("已加载 1 个步骤：");
  });

  it("keeps English source text for unsupported or missing templates", () => {
    expect(translate("Will run 2 steps.", "en")).toBe("Will run 2 steps.");
    expect(translate("Nothing matched here", "zh")).toBe("Nothing matched here");
  });
});

describe("language registry", () => {
  it("exposes registered languages from the dictionary files", () => {
    expect(SUPPORTED_LANGUAGES).toContain("en");
    expect(SUPPORTED_LANGUAGES).toContain("zh");
  });

  it("resolves locales by short code without touching runtime code", () => {
    expect(resolveLocale("zh-CN")).toBe("zh");
    expect(resolveLocale("zh_TW")).toBe("zh");
    expect(resolveLocale("fr-FR")).toBe("en");
  });
});

describe("Obsidian language detection", () => {
  it("maps Obsidian's Chinese locale to Chinese", () => {
    globals.window = { moment: { locale: () => "zh-cn" } };
    expect(detectLanguage()).toBe("zh");
  });

  it("falls back to English for unsupported locales", () => {
    globals.window = { moment: { locale: () => "fr" } };
    expect(detectLanguage()).toBe("en");
  });

  it("uses i18next as a fallback when moment is unavailable", () => {
    globals.window = { i18next: { language: "zh-TW" } };
    expect(detectLanguage()).toBe("zh");
  });

  it("initializes the active language from Obsidian on load", () => {
    globals.window = { moment: { locale: () => "zh" } };
    initLanguageMode();
    expect(get(languageMode)).toBe("zh");
    expect(t("Compile")).toBe("编译");

    globals.window = { moment: { locale: () => "de" } };
    initLanguageMode();
    expect(get(languageMode)).toBe("en");
    expect(t("Compile")).toBe("Compile");
  });
});

describe("tData — data labels use a single language", () => {
  it("maps the canonical English value to Chinese in Chinese mode", () => {
    globals.window = { moment: { locale: () => "zh" } };
    initLanguageMode();
    expect(tData("Note")).toBe("注");
  });

  it("keeps the English value in English mode", () => {
    globals.window = { moment: { locale: () => "en" } };
    initLanguageMode();
    expect(tData("Note")).toBe("Note");
  });

  it("returns custom labels unchanged", () => {
    globals.window = { moment: { locale: () => "zh" } };
    initLanguageMode();
    expect(tData("说明")).toBe("说明");
  });
});
