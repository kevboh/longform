import { describe, expect, it } from "vitest";
import type { Workflow } from "src/compile/steps/abstract-compile-step";
import {
  mapCurrentDraft,
  mapDraftsUsingWorkflow,
  withWorkflowAdded,
  withWorkflowLinked,
  withWorkflowRenamed,
} from "src/compile/workflow-names";
import type { Draft } from "src/model/types";

function makeWorkflow(name: string): Workflow {
  return { name, description: "Original description", steps: [] };
}

const A = makeWorkflow("A");
const B = makeWorkflow("B");

describe("withWorkflowAdded", () => {
  it("adds an empty workflow", () => {
    expect(withWorkflowAdded({ A, B }, "C")).toEqual({
      A,
      B,
      C: { name: "C", description: "", steps: [] },
    });
  });

  it("refuses a name that another workflow has", () => {
    expect(withWorkflowAdded({ A, B }, "B")).toBeNull();
  });
});

describe("withWorkflowRenamed", () => {
  it("renames a workflow and keeps its contents", () => {
    expect(withWorkflowRenamed({ A, B }, "A", "C")).toEqual({
      B,
      C: makeWorkflow("C"),
    });
  });

  it("changes nothing when the name is unchanged", () => {
    const workflows = { A, B };
    expect(withWorkflowRenamed(workflows, "A", "A")).toBe(workflows);
  });

  it("refuses a name that another workflow has", () => {
    expect(withWorkflowRenamed({ A, B }, "A", "B")).toBeNull();
  });

  it("changes nothing when the workflow to rename is missing", () => {
    const workflows = { A, B };
    expect(withWorkflowRenamed(workflows, "Gone", "C")).toBe(workflows);
    expect(withWorkflowRenamed(workflows, "Gone", "B")).toBe(workflows);
  });
});

describe("linking drafts", () => {
  const makeDraft = (workflow: string | null, index = 0): Draft => ({
    format: "single",
    title: "Project",
    titleInFrontmatter: true,
    draftTitle: null,
    vaultPath: `${index}.md`,
    workflow,
  });
  const workflowsOf = (drafts: Draft[]) => drafts.map((d) => d.workflow);

  it("links a draft to a workflow", () => {
    const draft = makeDraft("A");

    const linked = withWorkflowLinked(draft, "C");

    expect(linked).toEqual(makeDraft("C"));
    expect(draft.workflow).toEqual("A");
  });

  it("updates only the current draft", () => {
    const drafts = ["A", "A", "B", null].map(makeDraft);
    expect(workflowsOf(drafts)).toEqual(["A", "A", "B", null]);

    const linked = mapCurrentDraft(drafts, 0, (draft) =>
      withWorkflowLinked(draft, "C")
    );

    expect(workflowsOf(linked)).toEqual(["C", "A", "B", null]);
    expect(workflowsOf(drafts)).toEqual(["A", "A", "B", null]);
  });

  it("updates every draft that uses a workflow", () => {
    const drafts = ["A", "A", "B", null].map(makeDraft);
    expect(workflowsOf(drafts)).toEqual(["A", "A", "B", null]);

    const linked = mapDraftsUsingWorkflow(drafts, "A", (draft) =>
      withWorkflowLinked(draft, "C")
    );

    expect(workflowsOf(linked)).toEqual(["C", "C", "B", null]);
    expect(workflowsOf(drafts)).toEqual(["A", "A", "B", null]);
  });
});
