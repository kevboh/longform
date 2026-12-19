import type { Workflow } from "./steps/abstract-compile-step";
import type { Draft } from "src/model/types";

/**
 * Add an empty workflow called `name`, or rename the workflow `renaming` to it.
 * @returns The resulting workflows, or `null` if another workflow has that name.
 * Returns `workflows` itself if the name is unchanged or there is no workflow to rename.
 */
export function withWorkflowNamed(
  workflows: Record<string, Workflow>,
  name: string,
  renaming: string | null
): Record<string, Workflow> | null {
  const names = Object.keys(workflows);
  if (name === renaming || (renaming !== null && !names.includes(renaming))) {
    return workflows;
  }
  if (names.includes(name)) {
    return null;
  }
  if (renaming === null) {
    return { ...workflows, [name]: { name, description: "", steps: [] } };
  }
  const { [renaming]: renamed, ...others } = workflows;
  return { ...others, [name]: { ...renamed, name } };
}

/**
 * Link the draft at `currentIndex` to the workflow called `name`. If that workflow
 * was renamed from `renaming`, also link every other draft that used the old name.
 */
export function withWorkflowLinked(
  drafts: Draft[],
  currentIndex: number,
  name: string,
  renaming: string | null
): Draft[] {
  return drafts.map((draft, index) =>
    index === currentIndex ||
    (renaming !== null && draft.workflow === renaming)
      ? { ...draft, workflow: name }
      : draft
  );
}
