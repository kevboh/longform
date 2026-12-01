# Developing Longform

This document describes how Longform is put together and how to work on it. User-facing documentation lives in the rest of [`docs/`](./); this page is aimed at contributors and at anyone reading the source.

## Repository and CI

Longform's upstream repository is [`kevboh/longform`](https://github.com/kevboh/longform).

CI is [`.github/workflows/unit-tests.yml`](../.github/workflows/unit-tests.yml). It runs on pushes and pull requests to `main`, uses Node 20, and runs `npm ci` followed by `npm run test:unit`.

## Setup, build, and test

```sh
npm ci                 # install dependencies
npm run dev            # rollup in watch mode
npm run build          # lint, then production bundle
npm run lint           # svelte-check + eslint
npm run test:unit      # vitest
```

- `npm run dev` writes the plugin bundle (plus `manifest.json` and `styles.css`) into `test-longform-vault/.obsidian/plugins/longform`, the development vault.
- `npm run build` writes the production bundle to `main.js` at the repository root. It runs `npm run lint` first.
- Dependencies: `@popperjs/core`, `lodash`, `sortablejs`, and `svelte`. The bundle is CommonJS and externalizes `obsidian`; `@rollup/plugin-node-resolve` runs with `browser: true`, which leaves Node built-ins external rather than bundling them.
- `tsconfig.json` sets `baseUrl: "."`, so source and test imports use `src/...` specifiers. `vitest.config.ts` does not add a `src` alias; it aliases only `obsidian` to `test/__mocks__/obsidian.ts`.

### Platform and mobile

`manifest.json` sets `"isDesktopOnly": false` and `"minAppVersion": "1.0"`, so the plugin is declared mobile-compatible. There is a single build target, not a separate mobile bundle. Platform-specific behavior uses Obsidian's `Platform`:

- `Platform.isMobile` and `Platform.isMobileApp` in `src/view/explorer/SceneList.svelte` adjust tap/context-menu behavior.
- `Platform.isWin` in `src/view/utils.ts` handles a Windows-specific shortcut label.

There is no use of `Platform.isDesktop`, `FileSystemAdapter.getBasePath`, or any vault-path-to-absolute-path conversion. All file access goes through vault-relative paths and `app.vault.adapter`.

## Source layout

- `src/main.ts` — plugin lifecycle, settings load/save, view registration, and event wiring.
- `src/model/` — data model and state: `types.ts` (settings and draft types), `stores.ts` (Svelte stores and derivations), `store-vault-sync.ts` (vault discovery and sync), `draft-sort.ts` (draft ordering), `draft-utils.ts` (frontmatter and scene helpers), `scene-navigation.ts` (path and scene lookups), `user-script-observer.ts` (user script loading).
- `src/view/` — Svelte UI: the explorer pane, project lifecycle modals, Compile UI, and the settings tab.
- `src/commands/` — Obsidian command builders.
- `src/compile/` — the compile pipeline and built-in steps.
- `test/` — Vitest tests mirroring `src/`. `test-longform-vault/` is the development vault.

The pane itself is `ExplorerPane` (an Obsidian `ItemView`), which mounts `ExplorerView`. `ExplorerView` always renders `ProjectPicker` (project dropdown, plus a draft dropdown when the project has multiple drafts) and then the active tab: `SceneList` + `NewSceneField`, `ProjectDetails` (which nests `DraftList`), or `CompileView`. Single-scene drafts have only the Project and Compile tabs.

## Drafts and projects

A draft is represented by an **index file**: a Markdown note whose frontmatter contains a `longform` entry. See [INDEX_FILE.md](./INDEX_FILE.md) for the frontmatter schema. `format: "single"` uses the index file itself as the writing document; `format: "scenes"` stores scene order in the index frontmatter and keeps scene files in the configured scene folder.

### Discovery and storage

`StoreVaultSync.initialize()` waits for sync if configured and then calls `discoverDrafts()` in `src/model/store-vault-sync.ts`:

1. `vault.getMarkdownFiles()` returns every Markdown file in the vault. The Obsidian API does **not** guarantee an order for this list.
2. `resolveIfLongformFile` keeps files whose cached frontmatter has a `longform` entry.
3. `draftFor` parses the entry into a `Draft`, returning `null` for unsupported formats. Scenes are reconciled against the files actually present in the scene folder.
4. The resulting array is written to the `drafts` store with `draftsStore.set(...)`. The store preserves discovery order; no sorting happens here.

After initialization, `fileMetadataChanged`, `fileCreated`, `fileDeleted`, and `fileRenamed` keep the store in sync. New or changed drafts are appended or replaced in place, and the store is watched so edits are written back to frontmatter.

### `title` vs `draftTitle`

- `title` is the **project** title. Drafts with the same `title` are grouped and presented as versions of one project. If omitted, the index filename is used.
- `draftTitle` is an optional **per-draft display name** (the "Draft Name/Version" field in the New Draft modal). It does not affect grouping.

### Draft ordering

`projects` in `src/model/stores.ts` sorts draft groups by project `title`, then orders the drafts inside each group with `sortDrafts` from `src/model/draft-sort.ts`. The sort key is `draftTitle`, falling back to the index file's basename without `.md`. Sorting uses `Intl.Collator` with `numeric: true` and `sensitivity: "base"`, so embedded numbers sort naturally and names compare case-insensitively. Ties are broken by vault path for determinism.

The direction comes from the `draftSortDirection` setting (`"asc"` by default, `"desc"` optional). `latestDraft` always means the greatest name regardless of display direction. Both the draft dropdown in `ProjectPicker.svelte` and the Drafts list in `DraftList.svelte` read the same derived `selectedProject`, so they stay consistent. The compile-project picker (`src/commands/compile.ts`) and the jump-to-project modal (`src/commands/navigation.ts`) also iterate that ordered group. `JumpModal` subclasses Obsidian's `FuzzySuggestModal` and renders its `Map` in insertion order, so callers control the order.

`longform.draftNumber` is a legacy documented field that **is not implemented**: it is not in the `Draft` types, is never read, and `setDraftOnFrontmatterObject` rebuilds the `longform` entry so any manually added value is dropped on the next write. Do not rely on it for ordering. (The old docs row was removed.)

### Creating a draft, including `copyScenes`

`NewDraftModal.svelte` collects a name and a "Copy Scenes" toggle (scene drafts only), generates a path, and calls `createDraft(newVaultPath, draft, draftTitle, copyScenes)` in `src/view/project-lifecycle/new-draft-modal/index.ts`.

- **Single-format draft:** the path is `<parent>/<name>.md`. `createDraft` clones the draft, sets `title: draft.title`, `titleInFrontmatter: true`, and `draftTitle`, then calls `insertDraftIntoFrontmatter` and selects/opens the new file.
- **Scene-format draft:** the path is `<parent>/<name>/Index.md`. `createDraft` creates the new draft folder if needed. When `copyScenes` is true, it copies each scene from `scenePath(scene.title, draft, vault)` to `scenePathForFolder(scene.title, <new draft folder>/<draft.sceneFolder>)`. The new draft's `scenes` array is the copied scene list; when `copyScenes` is false the array is empty. It then inserts the index frontmatter and selects the draft.
- Note that only the draft's parent folder is created; the code assumes any nested `sceneFolder` under it already exists.

`insertDraftIntoFrontmatter` (`src/model/draft-utils.ts`) creates an empty file if the target does not exist, then calls `app.fileManager.processFrontMatter` to set the `longform` entry. Errors are caught and logged.

## Settings

Settings are defined by `LongformPluginSettings` and `DEFAULT_SETTINGS` in `src/model/types.ts`, exposed as the `pluginSettings` writable store in `src/model/stores.ts`, and rendered by `LongformSettingsTab` in `src/view/settings/LongformSettings.ts`.

Persistence lives in `src/main.ts`:

- `loadSettings()` merges loaded data with defaults and keeps the keys in `TRACKED_SETTINGS_PATHS` when it populates the store.
- A subscription to `pluginSettings` compares the new value against `cachedSettings` for keys in `PASSTHROUGH_SAVE_SETTINGS_PATHS`; when one changes it calls `saveSettings()`.
- `saveSettings()` serializes workflows and calls Obsidian's `saveData(...)` (the plugin's `data.json`).

To add a persisted setting:

1. Add the field to `LongformPluginSettings` and a default to `DEFAULT_SETTINGS`.
2. Add it to both `TRACKED_SETTINGS_PATHS` (so it loads) and `PASSTHROUGH_SAVE_SETTINGS_PATHS` (so changes save automatically).
3. Add a control in `LongformSettingsTab.display()` that updates `pluginSettings`, e.g. `pluginSettings.update((s) => ({ ...s, myField: value }))`.

The settings tab has explicit sections, including **Compile**, where the user script folder is configured and loaded user steps are listed.

## Compile

The user-facing guide is [COMPILE.md](./COMPILE.md). This section covers the internals.

### Steps and workflows

A `Workflow` is a name, description, and ordered `CompileStep[]`. Step kinds are defined by `CompileStepKind` in `src/compile/steps/abstract-compile-step.ts`:

- **Scene** takes `CompileSceneInput[]` and returns scenes.
- **Join** takes scenes and returns a single `CompileManuscriptInput`.
- **Manuscript** takes and returns a manuscript.

`calculateWorkflow` in `src/compile/index.ts` validates the sequence: the first step must be Scene or Join; Scene/Join must precede the Join; after the Join, steps must support Manuscript; single-scene projects reject Join. Invalid workflows produce a `WorkflowError` and are not run.

### The step contract

`CompileStep` has `id`, a serializable `description`, `optionValues`, and `compile(input, context)` returning `CompileInput | Promise<CompileInput>`. It does **not** have `run` or `execute`.

- `CompileInput` is `CompileSceneInput[]` or `CompileManuscriptInput`. Scene inputs carry `path`, `name`, `contents`, `metadata`, and optional `indentationLevel`/`numbering`; manuscript inputs carry `contents`.
- `CompileContext` carries `kind`, `optionValues`, `projectPath`, `draft`, `app`, and `utilities.normalizePath`. Content is passed as the first argument, not in the context.
- `makeBuiltinStep(v, isScript = false)` fills `description.canonicalID` and `isScript` and initializes `optionValues` from each option's default.

Option types are `Boolean`, `Text`, and `MultilineText` (`CompileStepOptionType`). `CompileStepView.svelte` renders them as a checkbox, single-line input, or textarea with the option's name and description.

### Built-in steps and registry

Built-ins live in `src/compile/steps/` and are exported in `BUILTIN_STEPS` from `src/compile/steps/index.ts`. The Add Step modal and workflow deserialization both read that registry. Current built-ins:

| Step               | ID                   | Kinds               | Options                                        |
| ------------------ | -------------------- | ------------------- | ---------------------------------------------- |
| Add Frontmatter    | `add-frontmatter`    | Manuscript          | `frontmatter` (MultilineText)                  |
| Concatenate Text   | `concatenate-text`   | Join                | `separator` (Text)                             |
| Prepend Title      | `prepend-title`      | Scene               | `format` (Text), `separator` (Text)            |
| Remove Comments    | `remove-comments`    | Scene, Manuscript   | `remove-markdown-comments`, `remove-html-comments` (Boolean) |
| Remove Links       | `remove-links`       | Scene, Manuscript   | `remove-wikilinks`, `remove-external-links` (Boolean)        |
| Remove Strikethroughs | `remove-strikethroughs` | Scene, Manuscript | none                                      |
| Remove Checkboxes  | `remove-tasks`       | Scene, Manuscript   | none                                           |
| Strip Frontmatter  | `strip-frontmatter`  | Scene, Manuscript   | none                                           |
| Save as Note       | `write-to-note`      | Manuscript          | `target` (Text), `open-after` (Boolean)        |

There is no public API for third-party plugins to register steps. The supported extension path is user scripts (below).

### Execution

`compile(app, draft, workflow, kinds, statusCallback)` in `src/compile/index.ts`:

1. For a single-scene draft, reads the index file. For a multi-scene draft, reads each numbered scene, building `CompileSceneInput[]` with indentation and numbering.
2. For each step, builds a `CompileContext` using the step's `optionValues` (string `\n` escapes are converted to newlines) and calls `step.compile(input, context)`.
3. Threads the returned input into the next step. For a single-scene draft's Manuscript step it passes `{ contents: currentInput[0].contents }`.
4. Emits `CompileStatusStep` before each step, `CompileStatusError` if a step throws (logging the error), and `CompileStatusSuccess` at the end.

`compile()` itself does not write a final artifact. Output is produced by a step: the default workflow ends with Save as Note.

### Save as Note and output paths

`src/compile/steps/write-to-note.ts` substitutes `$1` with the draft title, rejects an empty target, and resolves the path:

- Leading `/` means relative to the vault root.
- Other paths are relative to the project folder.
- `.md` is appended when the final filename has no dot.
- `.`/`..` are resolved; moving above the vault root throws.
- The containing folder is created if needed, and contents are written with `app.vault.adapter.write`.
- `open-after` opens the result with `openLinkText`.

### Status and errors in the Compile UI

`CompileView.svelte` shows status inline in a `<span class="compile-status">`, not in a modal or Notice:

- Progress: `Step n/total (kind)`.
- Error: `${error}. See dev console for more details.` with an error style, restored after 10 seconds.
- Success: "Compiled manuscript." with a success style, restored after 3 seconds, plus an Obsidian Notice "Compile complete."

Workflow-validation errors also appear inline and disable the Compile button. The separate compile commands show validation via `Notice`. Steps have no supported channel for returning extra user-facing messages; the returned value is threaded as the next input.

### User script steps

User scripts are `.js` files in the folder configured under **Settings → Longform → Compile → User script step folder**. `UserScriptObserver` in `src/model/user-script-observer.ts` loads them:

- `loadUserSteps` lists files in the folder, keeps those ending in `js`, and loads each one. A failing script is logged (`skipping user script ... due to error`) and skipped; it does not break the others.
- `loadScript` reads the text and evaluates a CommonJS-style wrapper with `window.eval`:

  ```ts
  const evaluateScript = window.eval(
    "(function anonymous(require, module, exports){" + js + "\n})"
  );
  evaluateScript(_require, module, exports);
  ```

  `_require` is `window.require && window.require(s)`, so `require` works only where Obsidian exposes it (in practice, desktop). `exports.default || module.exports` is the loaded step.
- The loader converts string `availableKinds` and option `type` values into enum values, but it does **not validate** their shape or reject unknown values. Malformed scripts can produce `undefined` kinds/types or fail incidentally. The only explicit check is that an export exists.
- Reloaded scripts are merged into existing workflows by `canonicalID`, preserving each step's placement and compatible option values. Missing steps remain placeholders and are flagged invalid.

There is no plugin-level registration hook; the script folder is the extension mechanism. See [COMPILE.md](./COMPILE.md#user-script-steps) for the authoring format.

## Commands and external integration

Commands are registered from a fixed list, not discovered dynamically. `src/commands/index.ts` defines `commandBuilders`, and `addCommands(plugin)` registers each one in `main.ts`. Individual commands use `checkCallback`/`editorCheckCallback` to report whether they are usable based on Longform state.

The plugin does not inspect installed plugins through `app.plugins`, does not read `community-plugins.json`, and does not call `executeCommandById`. The only private API use is `plugin.app.internalPlugins.plugins["file-explorer"].instance.revealInFolder(...)` in `src/commands/navigation.ts`, which may break across Obsidian versions.

The codebase does not use `openExternal`, `showInFolder`, `openWithDefaultApp`, or `window.open`. Vault links are opened with `app.workspace.openLinkText`.

## Testing

Tests use Vitest and live in `test/`, mirroring `src/`. `vitest.config.ts` maps `obsidian` to `test/__mocks__/obsidian.ts`. Existing tests cover:

- `test/model/writing-session-tracker.test.ts` — `countWords` edge cases.
- `test/model/draft-sort.test.ts` — name sorting, direction, natural numbers, fallback and tie-breaking.
- `test/compile/steps/remove-tasks.test.ts` — checkbox/task removal, including fenced code blocks.
- `test/compile/steps/remove-links.test.ts` — wiki-link and external-link removal.

There are no tests for `store-vault-sync` or the full compile pipeline. Pure helpers (such as sorting or text transformation) live in modules that do not import Obsidian, so they can be tested directly.

## Test vault plugins

`test-longform-vault/.obsidian/plugins/` contains `hot-reload`, `longform`, `obsidian-minimal-settings`, `obsidian-style-settings`, and `templater-obsidian`. `community-plugins.json` enables only `longform` and `templater-obsidian`. The Pandoc plugin is not present.
