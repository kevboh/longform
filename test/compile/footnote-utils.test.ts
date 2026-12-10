import { describe, expect, it } from "vitest";
import {
  extractFootnotes,
  inlineFootnotes,
  processFootnotes,
} from "src/compile/footnote-utils";

describe("extractFootnotes", () => {
  it("extracts definition blocks with indented continuation lines", () => {
    const source =
      "Body[^a].\n[^a]: first line\n    continuation\n\nBody[^b].\n[^b]: second";
    const { body, definitions } = extractFootnotes(source);
    expect(definitions.map((d) => d.label)).toEqual(["a", "b"]);
    expect(definitions[0].block).toBe("[^a]: first line\n    continuation");
    expect(body).toBe("Body[^a].\n\nBody[^b].");
  });

  it("returns unchanged body when no definitions exist", () => {
    expect(extractFootnotes("plain text[^x] without defs")).toEqual({
      body: "plain text[^x] without defs",
      definitions: [],
    });
  });
});

describe("inlineFootnotes", () => {
  it("渲染兼容：正文干净、脚注在正文后空一行单独成段（含续行说明）", () => {
    const source =
      "第一章正文[^1]\n\n[^1]: 第一章的脚注。\n    续行说明。";
    // 正文与脚注之间恰好空一行（\n\n），脚注单独占一段
    expect(inlineFootnotes(source)).toBe(
      "第一章正文\n\n（注：第一章的脚注。 续行说明。）"
    );
  });

  it("替换引用并移除定义，渲染器无法再收集脚注", () => {
    const source =
      "Chapter one[^1].\n[^1]: note one\n\nChapter two[^2].\n[^2]: note two";
    const result = inlineFootnotes(source);
    expect(result).toBe(
      "Chapter one.\n\n（注：note one）\n\nChapter two.\n\n（注：note two）"
    );
    expect(result).not.toContain("[^");
    expect(result).not.toContain("]:");
  });

  it("连接缩进续行并支持自定义标签", () => {
    const result = inlineFootnotes(
      "Text[^x].\n[^x]: first\n    second\n    third",
      "Note"
    );
    expect(result).toBe("Text.\n\n（Note：first second third）");
  });

  it("leaves content without footnotes untouched", () => {
    expect(inlineFootnotes("no notes here")).toBe("no notes here");
  });

  it("preserves dollar signs and replacement patterns in note text", () => {
    expect(inlineFootnotes("Price[^p].\n[^p]: costs $& and $1")).toBe(
      "Price.\n\n（注：costs $& and $1）"
    );
  });
});

describe("processFootnotes", () => {
  const opts = { prefix: "$1-", moveToEnd: true, scene: { name: "One", ordinal: 0, numbering: [1] } };

  it("prefixes labels and moves definitions to the end of a scene", () => {
    const result = processFootnotes("Body[^1].\n[^1]: note", opts);
    expect(result).toBe("Body[^1-1].\n\n[^1-1]: note\n");
  });

  it("keeps definitions in place when moveToEnd is false", () => {
    const result = processFootnotes(
      "Body[^1].\n[^1]: note",
      { ...opts, moveToEnd: false }
    );
    expect(result).toBe("Body[^1-1].\n[^1-1]: note");
  });

  it("returns content unchanged when there are no definitions", () => {
    expect(processFootnotes("plain[^1]", opts)).toBe("plain[^1]");
  });
});
