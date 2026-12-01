# The Longform Pane

The Longform pane is the sidebar view where you browse and manage your projects. Open it with the **Longform: Open Longform pane** command (or the ribbon icon). Longform keeps projects in this pane rather than in the file explorer so that you can see every project regardless of where its index file lives.

## Project picker

At the top of the pane is a **project dropdown** listing the titles of all discovered projects in your vault.

- If the selected project has more than one draft, a second **draft dropdown** appears. It lists the drafts by their draft names.
- Below the dropdowns, the selected draft's index file path is shown. Click it to open that note.

Selecting a project opens its latest draft; you can then switch drafts from the draft dropdown.

## Tabs

The rest of the pane is split into tabs.

For a multi-scene project:

- **Scenes**
- **Project**
- **Compile**

For a single-scene project, the Scenes tab is not shown: the note itself is the manuscript, so only **Project** and **Compile** appear.

### Scenes tab

The Scenes tab lists the project's scenes in manuscript order.

- Drag scenes to reorder them, or drag left/right (or use the indent commands) to create nested scenes.
- If scene numbers are enabled in settings, each scene is prefixed with its number (for example `1.1.2`).
- The selected scene's note is highlighted, and clicking a scene opens it in the editor.
- Files in the scene folder that are not yet part of the project appear as unknown files, with controls to add or ignore them.
- New scenes can be created from the field at the bottom of the list.

### Project tab

The Project tab contains three sections:

- **Project Metadata** — the project title, and for multi-scene projects the scene folder and scene template.
- **Word Count** — scene, draft, and project word counts, plus session goal progress.
- **Drafts** — the drafts that share this project's title. The selected draft is highlighted. Click a draft to select it; right-click to rename it. The **+** button creates a new draft.

#### Draft order

Drafts within a project are sorted by name: their draft name if they have one, otherwise their index file name. The default order is ascending; you can switch to descending under **Settings → Longform → Draft order**. See [DEVELOPING.md](./DEVELOPING.md#draft-ordering) for the implementation.

### Compile tab

The Compile tab builds workflows that turn the project into a manuscript. See [COMPILE.md](./COMPILE.md).

## Other pane states

- If your vault predates Longform 2.0, the pane shows a **migration** prompt and a Migrate button. See [MIGRATING_FROM_VERSION_1_TO_2.md](./MIGRATING_FROM_VERSION_1_TO_2.md).
- If **Wait for Obsidian Sync** is enabled, the pane shows a spinner while Longform waits for the initial sync to finish.
