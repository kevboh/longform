import type { Workflow } from "./steps/abstract-compile-step";
import type { Draft } from "src/model/types";

/**
 * Add an empty workflow called `name`.
 * @returns The resulting workflows, or `null` if a workflow already has that name.
 */
export function withWorkflowAdded(
  workflows: Record<string, Workflow>,
  name: string
): Record<string, Workflow> | null {
  if (Object.keys(workflows).includes(name)) {
    return null;
  }
  return { ...workflows, [name]: { name, description: "", steps: [] } };
}

/**
 * Rename the workflow `oldName` to `newName`.
 * @returns The resulting workflows, or `null` if another workflow has the new name.
 * Returns `workflows` itself if the name is unchanged or there is no workflow to rename.
 */
export function withWorkflowRenamed(
  workflows: Record<string, Workflow>,
  oldName: string,
  newName: string
): Record<string, Workflow> | null {
  const names = Object.keys(workflows);
  if (newName === oldName || !names.includes(oldName)) {
    return workflows;
  }
  if (names.includes(newName)) {
    return null;
  }
  const { [oldName]: renamed, ...others } = workflows;
  return { ...others, [newName]: { ...renamed, name: newName } };
}

/** Link `draft` to the workflow called `name`. */
export function withWorkflowLinked(draft: Draft, name: string): Draft {
  return { ...draft, workflow: name };
}

/** Apply `update` to the draft at `currentIndex` only. */
export function mapCurrentDraft(
  drafts: Draft[],
  currentIndex: number,
  update: (draft: Draft) => Draft
): Draft[] {
  return drafts.map((draft, index) =>
    index === currentIndex ? update(draft) : draft
  );
}

/** Apply `update` to every draft that uses the workflow called `name`. */
export function mapDraftsUsingWorkflow(
  drafts: Draft[],
  name: string,
  update: (draft: Draft) => Draft
): Draft[] {
  return drafts.map((draft) =>
    draft.workflow === name ? update(draft) : draft
  );
}
