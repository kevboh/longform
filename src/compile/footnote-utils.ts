/**
 * Helpers for relocating and disambiguating Obsidian-style footnotes during
 * compilation. See https://github.com/kevboh/longform/issues/261.
 *
 * When scenes are concatenated, duplicate footnote labels can collide. This
 * module keeps definitions and references in sync while preserving Markdown
 * code examples and the author's paragraph spacing.
 */

export type FootnoteDefinition = {
  label: string;
  block: string;
};

export type FootnoteProcessOptions = {
  prefix: string;
  moveToEnd: boolean;
  scene?: {
    name: string;
    ordinal: number;
    numbering?: number[];
  };
  labelsToRelabel?: string[];
};

export type FootnoteScene = {
  contents: string;
  name: string;
  numbering?: number[];
};

function maskRange(mask: string[], start: number, end: number): void {
  for (let index = start; index < end; index++) {
    if (mask[index] !== "\n" && mask[index] !== "\r") mask[index] = " ";
  }
}

/** Return a same-length copy with fenced and inline code masked out. */
function maskMarkdownCode(text: string): string {
  const mask = text.split("");
  let fenceCharacter = "";
  let fenceLength = 0;
  let inlineTickLength = 0;
  let inlineStart = -1;
  let lineStart = 0;

  while (lineStart < text.length) {
    const newlineIndex = text.indexOf("\n", lineStart);
    const lineEnd = newlineIndex < 0 ? text.length : newlineIndex;
    const line = text.slice(lineStart, lineEnd).replace(/\r$/, "");

    if (fenceCharacter) {
      const closingFence = new RegExp(
        `^ {0,3}${fenceCharacter === "`" ? "`" : "~"}{${fenceLength},}[\\t ]*$`
      );
      maskRange(mask, lineStart, lineEnd);
      if (closingFence.test(line)) {
        fenceCharacter = "";
        fenceLength = 0;
      }
      lineStart = newlineIndex < 0 ? text.length : newlineIndex + 1;
      continue;
    }

    const fenceStart = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (inlineTickLength === 0 && fenceStart) {
      fenceCharacter = fenceStart[1][0];
      fenceLength = fenceStart[1].length;
      maskRange(mask, lineStart, lineEnd);
      lineStart = newlineIndex < 0 ? text.length : newlineIndex + 1;
      continue;
    }

    let index = lineStart;
    while (index < lineEnd) {
      if (text[index] === "`") {
        let runEnd = index + 1;
        while (runEnd < lineEnd && text[runEnd] === "`") runEnd++;
        const runLength = runEnd - index;

        if (inlineTickLength === 0) {
          inlineTickLength = runLength;
          inlineStart = index;
          maskRange(mask, index, runEnd);
        } else if (runLength === inlineTickLength) {
          maskRange(mask, index, runEnd);
          inlineTickLength = 0;
          inlineStart = -1;
        } else {
          maskRange(mask, index, runEnd);
        }
        index = runEnd;
        continue;
      }

      if (inlineTickLength > 0) maskRange(mask, index, index + 1);
      index++;
    }

    lineStart = newlineIndex < 0 ? text.length : newlineIndex + 1;
  }

  if (inlineTickLength > 0 && inlineStart >= 0) {
    for (let index = inlineStart; index < text.length; index++) {
      mask[index] = text[index];
    }
  }

  return mask.join("");
}

function replaceOutsideCode(
  text: string,
  pattern: RegExp,
  replace: (match: RegExpExecArray) => string
): string {
  const codeMask = maskMarkdownCode(text);
  const matches: Array<{ start: number; end: number; replacement: string }> = [];
  pattern.lastIndex = 0;

  let match: RegExpExecArray;
  while ((match = pattern.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (codeMask.slice(start, end) === match[0]) {
      matches.push({ start, end, replacement: replace(match) });
    }
    if (match[0].length === 0) pattern.lastIndex++;
  }

  let result = "";
  let cursor = 0;
  for (const item of matches) {
    result += text.slice(cursor, item.start) + item.replacement;
    cursor = item.end;
  }
  return result + text.slice(cursor);
}

function definitionMatch(line: string): RegExpMatchArray | null {
  return line.match(/^ {0,3}\[\^([^\]\s]+)\]:[ \t]?(.*)$/);
}

function isIndentedContent(line: string): boolean {
  return /^[ \t]+\S/.test(line);
}

/** Split content into body lines and footnote definition blocks. */
export function extractFootnotes(text: string): {
  body: string;
  definitions: FootnoteDefinition[];
} {
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const maskedLines = maskMarkdownCode(text).split(/\r?\n/);
  const removedLines = new Set<number>();
  const definitions: FootnoteDefinition[] = [];

  let index = 0;
  while (index < lines.length) {
    const match = definitionMatch(maskedLines[index]);
    if (!match) {
      index++;
      continue;
    }

    const definitionLines = [lines[index]];
    removedLines.add(index);
    index++;

    while (index < lines.length) {
      if (definitionMatch(maskedLines[index])) break;

      if (lines[index].trim() === "") {
        let nextContent = index + 1;
        while (
          nextContent < lines.length &&
          lines[nextContent].trim() === ""
        ) {
          nextContent++;
        }
        if (
          nextContent >= lines.length ||
          definitionMatch(maskedLines[nextContent]) ||
          !isIndentedContent(lines[nextContent])
        ) {
          break;
        }
        while (index < nextContent) {
          definitionLines.push(lines[index]);
          removedLines.add(index);
          index++;
        }
        continue;
      }

      definitionLines.push(lines[index]);
      removedLines.add(index);
      index++;
    }

    definitions.push({
      label: match[1],
      block: definitionLines.join(newline),
    });

    let previousLine = index - definitionLines.length;
    while (previousLine > 0 && lines[previousLine - 1].trim() === "") {
      previousLine--;
      removedLines.add(previousLine);
    }
  }

  const bodyLines = lines.filter(
    (_line, lineIndex) => !removedLines.has(lineIndex)
  );
  if (definitions.length > 0) {
    while (bodyLines.length > 0 && bodyLines[0].trim() === "") {
      bodyLines.shift();
    }
    while (
      bodyLines.length > 0 &&
      bodyLines[bodyLines.length - 1].trim() === ""
    ) {
      bodyLines.pop();
    }
  }

  return { body: bodyLines.join(newline), definitions };
}

/** Expand $1/$2/$3 placeholders in a prefix using scene metadata. */
function renderPrefix(
  format: string,
  scene: FootnoteProcessOptions["scene"]
): string {
  if (!format) return "";
  if (!scene) return format.replace(/\$[123]/g, "");

  const number = scene.numbering?.length
    ? scene.numbering.join(".")
    : String(scene.ordinal + 1);
  return format
    .replace(/\$1/g, sanitizeLabelPart(number))
    .replace(/\$2/g, sanitizeLabelPart(scene.name))
    .replace(/\$3/g, String(scene.ordinal + 1));
}

function sanitizeLabelPart(value: string): string {
  return value
    .trim()
    .replace(/[^\w\u4e00-\u9fff-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Relabel both references and definitions while leaving code untouched. */
function relabelInPlace(text: string, labels: string[], prefix: string): string {
  if (!prefix || labels.length === 0) return text;
  let result = text;
  for (const label of [...labels].sort((a, b) => b.length - a.length)) {
    if (!label) continue;
    const re = new RegExp(`\\[\\^${escapeRegExp(label)}\\]`, "g");
    result = replaceOutsideCode(result, re, () => `[^${prefix}${label}]`);
  }
  return result;
}

/** Convert footnotes into inline parenthetical notes at each reference. */
export function inlineFootnotes(
  contents: string,
  label = "",
  locale = getObsidianLocale()
): string {
  const { body, definitions } = extractFootnotes(contents);
  if (definitions.length === 0) return contents;

  const isChinese = locale.toLowerCase().startsWith("zh");
  const marker = label.trim() || (isChinese ? "注" : "Note");
  const open = isChinese ? "（" : "(";
  const close = isChinese ? "）" : ")";
  const colon = isChinese ? "：" : ":";
  const separator = isChinese ? "" : " ";
  const noteByLabel = new Map<string, string>();

  for (const definition of definitions) {
    const note = definition.block
      .replace(/^ {0,3}\[\^[^\]\s]+\]:[ \t]*/, "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join(" ");
    noteByLabel.set(definition.label, note);
  }

  let result = body;
  for (const [name, note] of noteByLabel) {
    const reference = new RegExp(
      `\\[\\^${escapeRegExp(name)}\\]([。，、；：！？,.!?;:]?)`,
      "g"
    );
    result = replaceOutsideCode(
      result,
      reference,
      (match) =>
        `${match[1] || ""}\n\n${open}${marker}${colon}${separator}${note}${close}`
    );
  }
  return result;
}

/** Resolve the active Obsidian locale, with browser language as a fallback. */
export function getObsidianLocale(): string {
  if (typeof window !== "undefined") {
    const obsidianWindow = window as any;
    if (
      obsidianWindow.moment &&
      typeof obsidianWindow.moment.locale === "function"
    ) {
      return String(obsidianWindow.moment.locale());
    }
    if (typeof obsidianWindow.i18next?.language === "string") {
      return obsidianWindow.i18next.language;
    }
  }
  if (typeof navigator !== "undefined" && navigator.language) {
    return navigator.language;
  }
  return "en";
}

function processFootnotesWithLabels(
  contents: string,
  opts: FootnoteProcessOptions,
  labels: string[]
): string {
  const { body, definitions } = extractFootnotes(contents);
  if (definitions.length === 0) return contents;

  const prefix = renderPrefix(opts.prefix, opts.scene);
  if (!opts.moveToEnd) return relabelInPlace(contents, labels, prefix);

  const relabeledBody = relabelInPlace(body, labels, prefix);
  const definitionBlock = definitions
    .map((definition) => relabelInPlace(definition.block, labels, prefix))
    .join("\n");
  return (
    [relabeledBody.trimEnd(), definitionBlock].filter(Boolean).join("\n\n") +
    "\n"
  );
}

/** Process footnotes within one scene or a single manuscript. */
export function processFootnotes(
  contents: string,
  opts: FootnoteProcessOptions
): string {
  const { definitions } = extractFootnotes(contents);
  return processFootnotesWithLabels(
    contents,
    opts,
    opts.labelsToRelabel ?? Array.from(new Set(definitions.map((d) => d.label)))
  );
}

/** Process a scene collection while preserving references to definitions in other scenes. */
export function processFootnotesInScenes(
  scenes: FootnoteScene[],
  options: Omit<FootnoteProcessOptions, "scene" | "labelsToRelabel">
): FootnoteScene[] {
  const definitionsByLabel = new Map<string, Set<number>>();
  const referencesByLabel = new Map<string, Set<number>>();

  scenes.forEach((scene, sceneIndex) => {
    const { definitions } = extractFootnotes(scene.contents);
    for (const definition of definitions) {
      const sceneIndexes = definitionsByLabel.get(definition.label) ?? new Set();
      sceneIndexes.add(sceneIndex);
      definitionsByLabel.set(definition.label, sceneIndexes);
    }

    const referencePattern = /\[\^([^\]\s]+)\](?!:)/g;
    replaceOutsideCode(scene.contents, referencePattern, (match) => {
      const sceneIndexes = referencesByLabel.get(match[1]) ?? new Set();
      sceneIndexes.add(sceneIndex);
      referencesByLabel.set(match[1], sceneIndexes);
      return match[0];
    });
  });

  return scenes.map((scene, sceneIndex) => {
    const localLabels: string[] = [];
    for (const [label, definitionScenes] of definitionsByLabel) {
      const referenceScenes = referencesByLabel.get(label) ?? new Set<number>();
      const hasCrossSceneReference = Array.from(referenceScenes).some(
        (referenceScene) => !definitionScenes.has(referenceScene)
      );
      if (!hasCrossSceneReference && definitionScenes.has(sceneIndex)) {
        localLabels.push(label);
      }
    }

    return {
      ...scene,
      contents: processFootnotesWithLabels(
        scene.contents,
        {
          ...options,
          scene: {
            name: scene.name,
            ordinal: sceneIndex,
            numbering: scene.numbering,
          },
        },
        localLabels
      ),
    };
  });
}
