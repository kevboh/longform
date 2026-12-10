import { describe, expect, it } from "vitest";
import { translate } from "src/i18n";

describe("i18n exact dictionary", () => {
  it("translates known UI strings in Chinese", () => {
    expect(translate("Compile", "zh")).toBe("编译");
    expect(translate("Rename", "zh")).toBe("重命名");
  });

  it("keeps English text in English mode", () => {
    expect(translate("Compile", "en")).toBe("Compile");
  });

  it("renders bilingual modes in the configured order", () => {
    expect(translate("Compile", "zh-en")).toBe("编译 / Compile");
    expect(translate("Compile", "en-zh")).toBe("Compile / 编译");
  });

  it("folds whitespace before lookup", () => {
    expect(translate("  Compile  ", "zh")).toBe("  编译  ");
  });
});

describe("i18n dynamic rules", () => {
  it("translates Rename/Delete with a quoted name", () => {
    expect(translate('Rename "Default Workflow"', "zh")).toBe(
      '重命名「默认工作流」'
    );
    expect(translate('Delete "My Workflow"', "zh")).toBe("删除「My Workflow」");
  });

  it("translates count-based notices", () => {
    expect(translate("Will run 3 steps.", "zh")).toBe("将执行 3 个步骤。");
    expect(translate("Loaded 2 steps:", "zh")).toBe("已加载 2 个步骤：");
  });

  it("translates workflow messages", () => {
    expect(translate('Imported workflow "Novel Chapters"', "zh")).toBe(
      '已导入工作流「小说分章」'
    );
    expect(translate("Move to: Draft B", "zh")).toBe("移动到：Draft B");
  });

  it("translated dynamic rules also work in bilingual mode", () => {
    const out = translate("Will run 2 steps.", "zh-en");
    expect(out).toContain("将执行 2 个步骤");
    expect(out).toContain("Will run 2 steps.");
  });

  it("returns unknown text unchanged", () => {
    expect(translate("Some untranslated string 42", "zh")).toBe(
      "Some untranslated string 42"
    );
  });
});
