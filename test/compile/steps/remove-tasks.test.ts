import { describe, expect, it } from "vitest";
import { removeTasksFromContent } from "src/compile/steps/remove-tasks";

describe("Removing Tasks", () => {
  it("removes checked and unchecked task items with each Markdown list marker", () => {
    expect(
      removeTasksFromContent(
        "- [ ] unchecked dash\n* [x] checked star\n+ [X] checked plus\nKeep this"
      )
    ).toEqual("Keep this");
  });

  it("preserves task-like lines inside fenced code blocks", () => {
    expect(
      removeTasksFromContent(
        "Before\n```markdown\n- [ ] example\n```\n- [ ] actual task\nAfter"
      )
    ).toEqual("Before\n```markdown\n- [ ] example\n```\nAfter");
  });

  it("preserves tilde-fenced code blocks", () => {
    expect(
      removeTasksFromContent("~~~markdown\n+ [ ] example\n~~~\n* [ ] actual task")
    ).toEqual("~~~markdown\n+ [ ] example\n~~~");
  });
});
