import { CompileStepKind, CompileStepOptionType, makeBuiltinStep, typeMismatchError, type CompileContext, type CompileInput } from "./abstract-compile-step";

export const AddFrontmatterStep = makeBuiltinStep({
    id: "add-frontmatter",
    description: {
        name: "Add Frontmatter",
        description: "Add YAML frontmatter to your manuscript",
        availableKinds: [CompileStepKind.Manuscript],
        options: [
            {
                id: "frontmatter",
                name: "Frontmatter",
                description: "YAML to be added to your manuscript's frontmatter.",
                type: CompileStepOptionType.MultilineText,
                default: "",
            }
        ]
    },
    compile(input: CompileInput, context: CompileContext): CompileInput {
        if (context.kind !== CompileStepKind.Manuscript) {
          throw new Error("Cannot add frontmatter to non-manuscript.");
        }
        if (Array.isArray(input)) {
          throw typeMismatchError("manuscript", context.kind, context);
        }

        const contents = [
            "---",
            context.optionValues["frontmatter"] as string,
            "---",
            input.contents,
        ].join("\n");

        return {
            contents,
        }
    }
})
