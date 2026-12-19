import { describe, expect, it } from "vitest";
import type { Workflow } from "src/compile/steps/abstract-compile-step";
import {
  withWorkflowLinked,
  withWorkflowNamed,
} from "src/compile/workflow-names";
import type { Draft } from "src/model/types";

function makeWorkflow(name: string): Workflow {
  return { name, description: "Original description", steps: [] };
}

const A = makeWorkflow("A");
const B = makeWorkflow("B");

describe("withWorkflowNamed", () => {
  it("adds an empty workflow", () => {
    expect(withWorkflowNamed({ A, B }, "C", null)).toEqual({
      A,
      B,
      C: { name: "C", description: "", steps: [] },
    });
  });

  it("renames a workflow and keeps its contents", () => {
    expect(withWorkflowNamed({ A, B }, "C", "A")).toEqual({
      B,
      C: makeWorkflow("C"),
    });
  });

  it("keeps a workflow that is renamed to its own name", () => {
    expect(withWorkflowNamed({ A, B }, "A", "A")).toEqual({ A, B });
  });

  it("refuses a name that another workflow has", () => {
    expect(withWorkflowNamed({ A, B }, "B", "A")).toBeNull();
    expect(withWorkflowNamed({ A, B }, "B", null)).toBeNull();
  });

  it("changes nothing when the workflow to rename is missing", () => {
    const workflows = { A, B };
    expect(withWorkflowNamed(workflows, "C", "Gone")).toBe(workflows);
    expect(withWorkflowNamed(workflows, "B", "Gone")).toBe(workflows);
  });
});

describe("withWorkflowLinked", () => {
  const drafts = ["A", "A", "B", null].map(
    (workflow, index): Draft => ({
      format: "single",
      title: "Project",
      titleInFrontmatter: true,
      draftTitle: null,
      vaultPath: `${index}.md`,
      workflow,
    })
  );
  const workflowsOf = (linked: Draft[]) => linked.map((d) => d.workflow);

  it("links every draft of a renamed workflow", () => {
    const linked = withWorkflowLinked(drafts, 0, "C", "A");
    expect(workflowsOf(linked)).toEqual(["C", "C", "B", null]);
  });

  it("links only the current draft to a new workflow", () => {
    const linked = withWorkflowLinked(drafts, 0, "C", null);
    expect(workflowsOf(linked)).toEqual(["C", "A", "B", null]);
  });
});
