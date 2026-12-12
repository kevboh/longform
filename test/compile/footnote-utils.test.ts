import { describe, expect, it } from "vitest";
import {
  extractFootnotes,
  inlineFootnotes,
  processFootnotes,
  processFootnotesInScenes,
} from "src/compile/footnote-utils";

describe("extractFootnotes", () => {
  it("extracts definitions with adjacent and indented continuation paragraphs", () => {
    const source = [
      "[^a]: First paragraph.",
      "Second paragraph.",
      "",
      "[^b]: First paragraph.",
      "    Second paragraph.",
      "",
      "[^c]: First paragraph.",
      "",
      "    Second paragraph.",
      "",
      "Regular paragraph.",
    ].join("\n");

    const { body, definitions } = extractFootnotes(source);
    expect(definitions.map((definition) => definition.label)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(definitions[0].block).toBe(
      "[^a]: First paragraph.\nSecond paragraph."
    );
    expect(definitions[1].block).toBe(
      "[^b]: First paragraph.\n    Second paragraph."
    );
    expect(definitions[2].block).toBe(
      "[^c]: First paragraph.\n\n    Second paragraph."
    );
    expect(body).toBe("Regular paragraph.");
  });

  it("ignores footnote-looking text in fenced and inline code", () => {
    const source = [
      "A literal `[^inline]` reference.",
      "",
      "```markdown",
      "[^example]: This is code, not a definition.",
      "A literal [^fenced] reference.",
      "```",
      "",
      "Text[^real].",
      "[^real]: A real note.",
    ].join("\n");

    const { body, definitions } = extractFootnotes(source);
    expect(definitions.map((definition) => definition.label)).toEqual([
      "real",
    ]);
    expect(body).toContain("`[^inline]`");
    expect(body).toContain("[^example]: This is code, not a definition.");
    expect(body).toContain("A literal [^fenced] reference.");
  });

  it("returns unchanged body when no definitions exist", () => {
    const source = "Plain text[^x] without a definition.";
    expect(extractFootnotes(source)).toEqual({
      body: source,
      definitions: [],
    });
  });
});

describe("inlineFootnotes", () => {
  it("renders a locale-appropriate English note by default", () => {
    const source = "Chapter text[^1].\n[^1]: An explanatory note.";
    expect(inlineFootnotes(source, "", "en-US")).toBe(
      "Chapter text.\n\n(Note: An explanatory note.)"
    );
  });

  it("uses the Chinese marker for a Chinese Obsidian locale", () => {
    const source = "Chapter text[^1].\n[^1]: An explanatory note.";
    expect(inlineFootnotes(source, "", "zh-CN")).toBe(
      "Chapter text.\n\n（注：An explanatory note.）"
    );
  });

  it("uses a custom label and leaves code examples untouched", () => {
    const source = [
      "Text[^x].",
      "",
      "`Literal [^x]`",
      "[^x]: The note.",
    ].join("\n");
    expect(inlineFootnotes(source, "Note", "en")).toBe(
      "Text.\n\n(Note: The note.)\n\n`Literal [^x]`"
    );
  });

  it("preserves unrelated paragraph spacing", () => {
    const source = [
      "Section one.",
      "",
      "",
      "Section two[^1].",
      "[^1]: A note.",
      "",
      "Section three.",
    ].join("\n");
    expect(inlineFootnotes(source, "Note", "en")).toBe(
      "Section one.\n\n\nSection two.\n\n(Note: A note.)\n\nSection three."
    );
  });

  it("leaves content without footnotes untouched", () => {
    const source = "No notes here.";
    expect(inlineFootnotes(source, "", "en")).toBe(source);
  });
});

describe("processFootnotes", () => {
  const options = {
    prefix: "$1-",
    moveToEnd: true,
    scene: { name: "One", ordinal: 0, numbering: [1] },
  };

  it("prefixes local labels and moves definitions to the end of a scene", () => {
    const result = processFootnotes("Body[^1].\n[^1]: A note.", options);
    expect(result).toBe("Body[^1-1].\n\n[^1-1]: A note.\n");
  });

  it("keeps definitions in place when moveToEnd is false", () => {
    const result = processFootnotes(
      "Body[^1].\n[^1]: A note.",
      { ...options, moveToEnd: false }
    );
    expect(result).toBe("Body[^1-1].\n[^1-1]: A note.");
  });

  it("preserves blank lines between unrelated sections", () => {
    const source = [
      "Section one.",
      "",
      "",
      "Section two[^1].",
      "[^1]: A note.",
      "",
      "Section three.",
    ].join("\n");
    expect(processFootnotes(source, options)).toBe(
      "Section one.\n\n\nSection two[^1-1].\n\nSection three.\n\n[^1-1]: A note.\n"
    );
  });

  it("does not relabel footnote-like text inside a fenced code block", () => {
    const source = [
      "A real reference[^1].",
      "```markdown",
      "[^1]: Example definition.",
      "Literal reference [^1].",
      "```",
      "[^1]: The actual note.",
    ].join("\n");

    expect(processFootnotes(source, options)).toBe(
      "A real reference[^1-1].\n```markdown\n[^1]: Example definition.\nLiteral reference [^1].\n```\n\n[^1-1]: The actual note.\n"
    );
  });

  it("leaves references and definitions unprefixed when they cross scenes", () => {
    const scenes = processFootnotesInScenes(
      [
        { name: "Scene A", contents: "He left.[^1]" },
        { name: "Scene B", contents: "[^1]: He returned." },
      ],
      { prefix: "$3-", moveToEnd: true }
    );

    expect(scenes[0].contents).toBe("He left.[^1]");
    expect(scenes[1].contents).toBe("[^1]: He returned.\n");
  });

  it("disambiguates duplicate labels when references stay within each scene", () => {
    const scenes = processFootnotesInScenes(
      [
        { name: "Scene A", contents: "A[^1].\n[^1]: First note." },
        { name: "Scene B", contents: "B[^1].\n[^1]: Second note." },
      ],
      { prefix: "$3-", moveToEnd: true }
    );

    expect(scenes.map((scene) => scene.contents)).toEqual([
      "A[^1-1].\n\n[^1-1]: First note.\n",
      "B[^2-1].\n\n[^2-1]: Second note.\n",
    ]);
  });

  it("returns content unchanged when there are no definitions", () => {
    const source = "Plain text[^1].";
    expect(processFootnotes(source, options)).toBe(source);
  });
});
