import { afterEach, describe, expect, it } from "vitest";
import { get } from "svelte/store";
import {
  detectLanguage,
  initLanguageMode,
  languageMode,
  t,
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
