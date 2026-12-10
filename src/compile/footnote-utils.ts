/**
 * Helpers for relocating and disambiguating Obsidian-style footnotes during
 * compilation. See https://github.com/kevboh/longform/issues/261.
 *
 * Obsidian footnotes look like:
 *   Some text[^1].
 *   [^1]: The footnote body.
 *       An indented continuation line.
 *
 * When several scenes are concatenated, two scenes using `[^1]` collide and
 * all references resolve to a single definition. Prefixing labels per scene
 * keeps each chapter's footnotes independent.
 */

export type FootnoteDefinition = {
  label: string;
  /** The full definition block, including indented continuation lines. */
  block: string;
};

export type FootnoteProcessOptions = {
  /** Prefix format applied in scene mode. $1 = scene number, $2 = scene name, $3 = scene index. */
  prefix: string;
  /** Move extracted definitions to the end of the unit rather than leaving them in place. */
  moveToEnd: boolean;
  /** Scene metadata, present only for scene-kind steps. */
  scene?: {
    name: string;
    ordinal: number;
    numbering?: number[];
  };
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeLabelPart(value: string): string {
  return value
    .trim()
    .replace(/[^\w\u4e00-\u9fff-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Split content into body lines and footnote definition blocks. */
export function extractFootnotes(text: string): {
  body: string;
  definitions: FootnoteDefinition[];
} {
  const lines = text.split(/\r?\n/);
  const outLines: string[] = [];
  const definitions: FootnoteDefinition[] = [];
  const defStart = /^\[\^([^\]\s]+)\]:[ \t]?(.*)$/;
  const continuation = /^[ \t]+\S/;

  let i = 0;
  while (i < lines.length) {
    const match = lines[i].match(defStart);
    if (!match) {
      outLines.push(lines[i]);
      i++;
      continue;
    }

    const block: string[] = [lines[i]];
    i++;
    // Definition bodies are indented continuation lines; blank lines terminate.
    while (i < lines.length && continuation.test(lines[i])) {
      block.push(lines[i]);
      i++;
    }
    definitions.push({ label: match[1], block: block.join("\n") });
  }

  return { body: outLines.join("\n"), definitions };
}

/** Expand $1/$2/$3 placeholders in a prefix using scene metadata. */
function renderPrefix(
  format: string,
  scene: FootnoteProcessOptions["scene"]
): string {
  if (!format) return "";
  if (!scene) {
    // Manuscript mode has no per-scene identity; numeric placeholders dropped.
    return format.replace(/\$[123]/g, "");
  }
  const number = scene.numbering?.length
    ? scene.numbering.join(".")
    : String(scene.ordinal + 1);
  return format
    .replace(/\$1/g, sanitizeLabelPart(number))
    .replace(/\$2/g, sanitizeLabelPart(scene.name))
    .replace(/\$3/g, String(scene.ordinal + 1));
}

/**
 * Prefix footnote labels in-place (both references and definitions) without
 * relocating them. Used when "move to end" is off.
 */
function relabelInPlace(text: string, labels: string[], prefix: string): string {
  if (!prefix) return text;
  let result = text;
  for (const label of [...labels].sort((a, b) => b.length - a.length)) {
    if (!label) continue;
    const re = new RegExp(`\\[\\^${escapeRegExp(label)}\\]`, "g");
    result = result.replace(re, `[^${prefix}${label}]`);
  }
  return result;
}

/**
 * Convert footnotes into inline parenthetical notes at each reference.
 *
 * Markdown footnote definitions ([^id]: ...) are document-scoped: renderers
 * such as Obsidian Reading Mode and macOS Quick Look collect every definition
 * at the end of the document regardless of where it appears in the source.
 * Replacing the reference with inline text is the only way to get
 * render-safe, chapter-local notes in a single Markdown file.
 */
export function inlineFootnotes(contents: string, label = "注"): string {
  const { body, definitions } = extractFootnotes(contents);
  if (definitions.length === 0) return contents;

  const marker = (label || "注").trim() || "注";
  const noteByLabel = new Map<string, string>();
  for (const def of definitions) {
    const text = def.block
      .replace(/^\[\^[^\]\s]+\]:[ \t]*/, "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join(" ");
    noteByLabel.set(def.label, text);
  }

  let result = body;
  for (const [name, text] of noteByLabel) {
    // 渲染兼容格式：正文行保持干净，脚注在引用处另起一段显示。
    // 紧跟引用标记后的标点保留在正文行尾，避免标点被挤到脚注段里。
    const re = new RegExp(
      `\\[\\^${escapeRegExp(name)}\\]([。，、；：！？,.!?;:]?)`,
      "g"
    );
    result = result.replace(
      re,
      (_m, punct) => `${punct || ""}\n\n（${marker}：${text}）`
    );
  }
  // extractFootnotes 抽走定义后会留下空行；合并多余空行并去掉首尾空白，
  // 保证正文与脚注之间恰好空一行。
  return result.replace(/\n{3,}/g, "\n\n").trim();
}

/** Process footnotes for a single unit of text (one scene or the manuscript). */
export function processFootnotes(
  contents: string,
  opts: FootnoteProcessOptions
): string {
  const { body, definitions } = extractFootnotes(contents);
  if (definitions.length === 0) return contents;

  const prefix = renderPrefix(opts.prefix, opts.scene);

  const labels = Array.from(new Set(definitions.map((d) => d.label)));

  if (!opts.moveToEnd) {
    // Only disambiguate labels; leave definitions where the author placed them.
    return relabelInPlace(contents, labels, prefix);
  }

  // Move all definitions to the end of this unit.
  const relabeledBody = relabelInPlace(body, labels, prefix);
  const definitionBlock = definitions
    .map((d) => relabelInPlace(d.block, labels, prefix))
    .join("\n");
  return [relabeledBody.trimEnd(), definitionBlock].filter(Boolean).join("\n\n") + "\n";
}
