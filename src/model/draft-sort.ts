import type { Draft } from "./types";

export type DraftSortDirection = "asc" | "desc";

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

function basenameWithoutExtension(path: string): string {
  const name = path.split("/").pop() ?? path;
  return name.endsWith(".md") ? name.slice(0, -3) : name;
}

/**
 * The user-facing name a draft is sorted by: its `draftTitle` when set,
 * otherwise the basename of its index file.
 */
export function draftSortKey(draft: Draft): string {
  return draft.draftTitle || basenameWithoutExtension(draft.vaultPath);
}

/**
 * Returns a new array of drafts ordered by name. Ties are broken by vault
 * path so the result is deterministic even when two drafts share a name.
 */
export function sortDrafts(
  drafts: Draft[],
  direction: DraftSortDirection = "asc"
): Draft[] {
  const sign = direction === "desc" ? -1 : 1;
  return [...drafts].sort((a, b) => {
    const byName = collator.compare(draftSortKey(a), draftSortKey(b));
    if (byName !== 0) {
      return byName * sign;
    }
    return collator.compare(a.vaultPath, b.vaultPath);
  });
}

/**
 * The draft considered "latest": the one with the greatest name, regardless
 * of the display direction.
 */
export function latestDraft(drafts: Draft[]): Draft | undefined {
  if (drafts.length === 0) {
    return undefined;
  }
  const ascending = sortDrafts(drafts, "asc");
  return ascending[ascending.length - 1];
}
