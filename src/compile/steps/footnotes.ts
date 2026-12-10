import type { CompileManuscriptInput } from "..";
import type { CompileContext, CompileInput, CompileSceneInput } from "./abstract-compile-step";
import {
  CompileStepKind,
  CompileStepOptionType,
  makeBuiltinStep,
  typeMismatchError,
} from "./abstract-compile-step";
import { inlineFootnotes, processFootnotes } from "../footnote-utils";

/**
 * Keeps footnotes attached to each chapter. Issue #261:
 * https://github.com/kevboh/longform/issues/261
 *
 * Gives every scene's footnotes a unique label prefix (so `[^1]` in two scenes
 * no longer collides) and moves definitions to the end of each scene. Place
 * this step before "Concatenate Text" in the workflow.
 */
export const FootnotesStep = makeBuiltinStep({
  id: "footnotes",
  description: {
    name: "Footnotes",
    description:
      "Keeps footnotes at the end of each chapter: gives each scene's footnotes unique labels and moves definitions to the scene's end.",
    availableKinds: [CompileStepKind.Scene],
    options: [
      {
        id: "prefix",
        name: "Label Prefix",
        description:
          "Prefix for footnote labels to avoid collisions between scenes. $1=scene number, $2=scene name, $3=scene index.",
        type: CompileStepOptionType.Text,
        default: "$3-",
      },
      {
        id: "moveToEnd",
        name: "Move Definitions to End",
        description:
          "Move footnote definitions to the end of each scene. Uncheck to keep them where they were written.",
        type: CompileStepOptionType.Boolean,
        default: true,
      },
    ],
  },
  compile(input: CompileInput, context: CompileContext): CompileInput {
    if (!Array.isArray(input)) {
      throw typeMismatchError("scene[]", typeof input, context);
    }
    const prefix = String(context.optionValues["prefix"] ?? "$3-");
    const moveToEnd = context.optionValues["moveToEnd"] !== false;
    return input.map((scene: CompileSceneInput, index: number) => ({
      ...scene,
      contents: processFootnotes(scene.contents, {
        prefix,
        moveToEnd,
        scene: { name: scene.name, ordinal: index, numbering: scene.numbering },
      }),
    }));
  },
});

/**
 * Render-safe per-chapter notes. Replaces every footnote reference with an
 * inline parenthetical note and removes the `[^id]:` definition. Obsidian
 * Reading Mode and macOS Quick Look treat footnotes as document-scoped and
 * collect them at the end; inline text stays in place in every renderer.
 * Place this step before "Concatenate Text".
 */
export const InlineFootnotesStep = makeBuiltinStep({
  id: "inline-footnotes",
  description: {
    name: "Inline Footnotes (Render-safe)",
    description:
      "Replaces footnotes with inline notes at each reference, so they display in place in Reading Mode and Quick Look. Use instead of per-chapter Footnotes.",
    availableKinds: [CompileStepKind.Scene],
    options: [
      {
        id: "label",
        name: "Note label",
        description:
          "Text shown inside the parentheses before each note, e.g. 注 or Note.",
        type: CompileStepOptionType.Text,
        default: "注",
      },
    ],
  },
  compile(input: CompileInput, context: CompileContext): CompileInput {
    if (!Array.isArray(input)) {
      throw typeMismatchError("scene[]", typeof input, context);
    }
    const label =
      typeof context.optionValues["label"] === "string"
        ? (context.optionValues["label"] as string)
        : "注";
    return input.map((scene: CompileSceneInput) => ({
      ...scene,
      contents: inlineFootnotes(scene.contents, label),
    }));
  },
});

/**
 * Collects all footnotes into endnotes at the end of the compiled manuscript.
 * This preserves the behaviour requested as the optional "as now" mode in
 * issue #261. Place after "Concatenate Text".
 */
export const CollectFootnotesStep = makeBuiltinStep({
  id: "collect-footnotes",
  description: {
    name: "Collect Footnotes (Endnotes)",
    description:
      "Moves all footnote definitions to the end of the compiled manuscript as endnotes. Use instead of per-chapter Footnotes.",
    availableKinds: [CompileStepKind.Manuscript],
    options: [],
  },
  compile(input: CompileInput, context: CompileContext): CompileInput {
    if (Array.isArray(input)) {
      throw typeMismatchError("manuscript", "scene[]", context);
    }
    const manuscript = input as CompileManuscriptInput;
    return {
      ...manuscript,
      contents: processFootnotes(manuscript.contents, {
        prefix: "",
        moveToEnd: true,
      }),
    };
  },
});
