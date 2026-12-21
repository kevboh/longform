import { describe, expect, it, vi } from "vitest";
import type { Vault } from "obsidian";
import { scenePathForLocation } from "src/model/scene-navigation";
import type { Draft } from "src/model/types";

vi.mock("obsidian", () => ({ normalizePath: (path: string) => path }));

const vault = {
  getAbstractFileByPath: () => ({ parent: { path: "Novel" } }),
} as unknown as Vault;

const draft: Draft = {
  format: "scenes",
  title: "Novel",
  titleInFrontmatter: true,
  draftTitle: null,
  vaultPath: "Novel/Index.md",
  workflow: null,
  sceneFolder: "Scenes",
  scenes: [
    { title: "One", indent: 0 },
    { title: "One-a", indent: 1 },
    { title: "One-b", indent: 1 },
    { title: "Two", indent: 0 },
    { title: "Two-a", indent: 1 },
    { title: "Three", indent: 0 },
  ],
  ignoredFiles: null,
  unknownFiles: [],
  sceneTemplate: null,
};

function sceneAtIndent(
  position: "next" | "previous",
  from: string,
  sourceDraft = draft
): string | null {
  return scenePathForLocation(
    { position, maintainIndent: true },
    `Novel/Scenes/${from}.md`,
    [sourceDraft],
    vault
  );
}

describe("scenePathForLocation at indent", () => {
  it("goes to the nearest previous scene", () => {
    expect(sceneAtIndent("previous", "Three")).toBe("Novel/Scenes/Two.md");
    expect(sceneAtIndent("previous", "Two")).toBe("Novel/Scenes/One.md");
  });

  it("skips a nested scene after the nearest previous scene at this indent", () => {
    const nestedDraft: Draft = {
      ...draft,
      scenes: [
        { title: "Part one", indent: 0 },
        { title: "Opening", indent: 1 },
        { title: "Opening detail", indent: 2 },
        { title: "Closing", indent: 1 },
        { title: "Closing detail", indent: 2 },
        { title: "Part two", indent: 0 },
        { title: "Continuation", indent: 1 },
      ],
    };

    expect(sceneAtIndent("previous", "Continuation", nestedDraft)).toBe(
      "Novel/Scenes/Closing.md"
    );
  });

  it("does not reorder the draft scenes when finding the previous scene", () => {
    const scenesBeforeNavigation = structuredClone(draft.scenes);

    sceneAtIndent("previous", "Three");

    expect(draft.scenes).toEqual(scenesBeforeNavigation);
  });

  it("goes to the nearest next scene", () => {
    expect(sceneAtIndent("next", "One")).toBe("Novel/Scenes/Two.md");
    expect(sceneAtIndent("next", "Two")).toBe("Novel/Scenes/Three.md");
  });

  it("crosses parents in both directions", () => {
    expect(sceneAtIndent("previous", "Two-a")).toBe("Novel/Scenes/One-b.md");
    expect(sceneAtIndent("next", "One-b")).toBe("Novel/Scenes/Two-a.md");
  });

  it("returns null when there is no previous scene at that indent", () => {
    expect(sceneAtIndent("previous", "One")).toBeNull();
    expect(sceneAtIndent("previous", "One-a")).toBeNull();
  });
});
