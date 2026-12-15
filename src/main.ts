import {
  Plugin,
  WorkspaceLeaf,
  FileView,
  addIcon,
  Notice,
  TAbstractFile,
  TFolder,
  normalizePath,
} from "obsidian";
import { debounce, once, pick } from "lodash-es";
import { derived, type Unsubscriber } from "svelte/store";
import { get } from "svelte/store";

import {
  VIEW_TYPE_LONGFORM_EXPLORER,
  ExplorerPane,
} from "./view/explorer/ExplorerPane";
import {
  PASSTHROUGH_SAVE_SETTINGS_PATHS,
  type Draft,
  type LongformPluginSettings,
  type SerializedWorkflow,
  type WordCountSession,
} from "./model/types";
import { DEFAULT_SETTINGS, TRACKED_SETTINGS_PATHS } from "./model/types";
import { activeFile, goalProgress, selectedTab } from "./view/stores";
import { ICON_NAME, ICON_SVG } from "./view/icon";
import { LongformSettingsTab } from "./view/settings/LongformSettings";
import {
  deserializeWorkflow,
  serializeWorkflow,
} from "./compile/serialization";
import type { Workflow } from "./compile";
import { DEFAULT_WORKFLOWS } from "./compile";
import { UserScriptObserver } from "./model/user-script-observer";
import { StoreVaultSync } from "./model/store-vault-sync";
import {
  selectedDraft,
  selectedDraftVaultPath,
  workflows,
  initialized,
  pluginSettings,
  drafts,
  sessions,
} from "./model/stores";
import { addCommands } from "./commands";
import { determineMigrationStatus } from "./model/migration";
import { draftForPath } from "./model/scene-navigation";
import { WritingSessionTracker } from "./model/writing-session-tracker";
import NewProjectModal from "./view/project-lifecycle/new-project-modal";
import { LongformAPI } from "./api/LongformAPI";

const LONGFORM_LEAF_CLASS = "longform-leaf";

// TODO: Try and abstract away more logic from actual plugin hooks here

export default class LongformPlugin extends Plugin {
  // Local mirror of the pluginSettings store
  // since this class does a lot of ad-hoc settings fetching.
  // More efficient than a lot of get() calls.
  cachedSettings: LongformPluginSettings | null = null;
  private unsubscribeSettings: Unsubscriber | null = null;
  private unsubscribeWorkflows: Unsubscriber | null = null;
  private unsubscribeDrafts: Unsubscriber | null = null;
  private unsubscribeSelectedDraft: Unsubscriber | null = null;
  private unsubscribeSessions: Unsubscriber | null = null;
  private unsubscribeGoalNotification: Unsubscriber | null = null;
  private userScriptObserver: UserScriptObserver | null = null;
  writingSessionTracker: WritingSessionTracker | null = null;
  public api: LongformAPI = new LongformAPI();

  private storeVaultSync: StoreVaultSync | null = null;

  async onload(): Promise<void> {
    console.log(`[Longform] Starting Longform ${this.manifest.version}…`);
    addIcon(ICON_NAME, ICON_SVG);

    this.registerView(
      VIEW_TYPE_LONGFORM_EXPLORER,
      (leaf: WorkspaceLeaf) => new ExplorerPane(leaf)
    );

    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file: TAbstractFile) => {
        if (!(file instanceof TFolder)) {
          return;
        }
        menu.addItem((item) => {
          item
            .setTitle("Create Longform Project")
            .setIcon(ICON_NAME)
            .onClick(() => {
              new NewProjectModal(this.app, file).open();
            });
        });
      })
    );

    // Settings
    this.unsubscribeSettings = pluginSettings.subscribe(async (value) => {
      let shouldSave = false;

      const changeInKeys = (
        obj1: Record<string, any>,
        obj2: Record<string, any>,
        keys: string[]
      ): boolean => {
        return !!keys.find((k) => obj1[k] !== obj2[k]);
      };

      if (
        this.cachedSettings &&
        changeInKeys(
          this.cachedSettings,
          value,
          PASSTHROUGH_SAVE_SETTINGS_PATHS
        )
      ) {
        shouldSave = true;
      }

      this.cachedSettings = value;

      if (shouldSave) {
        await this.saveSettings();
      }
    });

    await this.loadSettings();
    this.addSettingTab(new LongformSettingsTab(this.app, this));

    this.storeVaultSync = new StoreVaultSync(this.app);

    this.app.workspace.onLayoutReady(this.postLayoutInit.bind(this));

    // Track active file
    activeFile.set(this.app.workspace.getActiveFile());
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => {
        if (!leaf) {
          return;
        }
        if (leaf.view instanceof FileView) {
          activeFile.set(leaf.view.file);
        }
        // NOTE: This may break, as it's undocumented.
        // Need some way to determine the empty state.
        else if (
          (leaf.view as any).emptyTitleEl &&
          (leaf.view as any).emptyStateEl
        ) {
          activeFile.set(null);
        }
      })
    );

    addCommands(this);

    // Dynamically style longform scenes
    this.registerEvent(
      this.app.workspace.on("layout-change", () => {
        this.styleLongformLeaves();
      })
    );
    this.unsubscribeDrafts = drafts.subscribe((allDrafts) => {
      this.styleLongformLeaves(allDrafts);
    });
  }

  onunload(): void {
    this.userScriptObserver?.destroy();
    this.storeVaultSync?.destroy();
    this.unsubscribeSettings?.();
    this.unsubscribeWorkflows?.();
    this.unsubscribeSelectedDraft?.();
    this.unsubscribeDrafts?.();
    this.unsubscribeSessions?.();
    this.unsubscribeGoalNotification?.();
    this.writingSessionTracker?.destroy();
    this.app.workspace
      .getLeavesOfType(VIEW_TYPE_LONGFORM_EXPLORER)
      .forEach((leaf) => leaf.detach());
  }

  async loadSettings(): Promise<void> {
    const settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());

    // deserialize iso8601 strings as dates

    const _pluginSettings: LongformPluginSettings = pick(
      settings,
      TRACKED_SETTINGS_PATHS
    ) as LongformPluginSettings;
    pluginSettings.set(_pluginSettings);
    selectedDraftVaultPath.set(_pluginSettings.selectedDraftVaultPath);
    determineMigrationStatus(_pluginSettings);

    // We load user scripts imperatively first to cover cases where we need to deserialize
    // workflows that may contain them.
    const userScriptFolder = settings["userScriptFolder"];
    const userScriptObserver = new UserScriptObserver(
      this.app.vault,
      userScriptFolder
    );
    this.userScriptObserver = userScriptObserver;
    await userScriptObserver.loadUserSteps();

    let _workflows = settings["workflows"];

    if (!_workflows) {
      console.log("[Longform] No workflows found; adding default workflow.");
      _workflows = DEFAULT_WORKFLOWS;
    }

    const deserializedWorkflows: Record<string, Workflow> = {};
    Object.entries(_workflows).forEach(([key, value]) => {
      deserializedWorkflows[key as string] = deserializeWorkflow(
        value as SerializedWorkflow
      );
    });
    workflows.set(deserializedWorkflows);

    const onStatusClick = () => {
      const file = get(activeFile);
      if (!file) {
        return false;
      }
      const draft = draftForPath(file.path, get(drafts));
      if (draft) {
        selectedDraftVaultPath.set(draft.vaultPath);
        this.initLeaf();
        const leaf = this.app.workspace
          .getLeavesOfType(VIEW_TYPE_LONGFORM_EXPLORER)
          .first();
        if (leaf) {
          this.app.workspace.revealLeaf(leaf);
        }

        selectedTab.set("Project");
      }
    };

    this.writingSessionTracker = new WritingSessionTracker(
      settings["sessions"],
      this.addStatusBarItem(),
      onStatusClick,
      this.app.vault
    );
  }

  async saveSettings(): Promise<void> {
    if (!this.cachedSettings) {
      return;
    }

    const _workflows = get(workflows);
    const serializedWorkflows: Record<string, SerializedWorkflow> = {};
    Object.entries(_workflows).forEach(([key, value]) => {
      serializedWorkflows[key as string] = serializeWorkflow(value);
    });

    await this.saveData({
      ...this.cachedSettings,
      workflows: serializedWorkflows,
    });
  }

  private async postLayoutInit(): Promise<void> {
    const userScriptObserver = this.userScriptObserver;
    const storeVaultSync = this.storeVaultSync;
    const writingSessionTracker = this.writingSessionTracker;
    if (!userScriptObserver || !storeVaultSync || !writingSessionTracker) {
      return;
    }

    userScriptObserver.beginObserving();

    // Initialize StoreVaultSync with sync awareness
    await storeVaultSync.initialize();

    // Continue with the rest of initialization only after sync is complete
    this.watchProjects();

    const defaultToScenes = once(function (d: Draft) {
      if (d && d.format === "scenes") {
        selectedTab.set("Scenes");
      }
    });

    this.unsubscribeSelectedDraft = selectedDraft.subscribe(async (d) => {
      if (!get(initialized) || !d) {
        return;
      }

      // On initial load, default to Scenes tab for multi-scene projects.
      defaultToScenes(d);

      pluginSettings.update((s) => ({
        ...s,
        selectedDraftVaultPath: d.vaultPath,
      }));
      this.cachedSettings = get(pluginSettings);
      await this.saveSettings();
    });

    // Workflows
    const saveWorkflows = debounce(() => {
      this.saveSettings();
    }, 3000);
    this.unsubscribeWorkflows = workflows.subscribe(() => {
      if (!get(initialized)) {
        return;
      }

      saveWorkflows();
    });

    // Sessions
    const saveSessions = debounce(async (toSave: WordCountSession[]) => {
      const cachedSettings = this.cachedSettings;
      if (!cachedSettings) {
        return;
      }
      if (cachedSettings.sessionStorage === "data") {
        pluginSettings.update((s) => {
          const toReturn = {
            ...s,
            sessions: toSave,
          };
          this.cachedSettings = toReturn;
          return toReturn;
        });
        await this.saveSettings();
      } else {
        // Save to either plugin or vault
        let file: string | null;
        if (cachedSettings.sessionStorage === "plugin-folder") {
          if (!this.manifest.dir) {
            console.error(`[Longform] No manifest.dir for saving sessions.`);
            return;
          }
          file = normalizePath(`${this.manifest.dir}/sessions.json`);
        } else {
          file = cachedSettings.sessionFile;
        }
        if (!file) {
          return;
        }
        const data = JSON.stringify(toSave);
        await this.app.vault.adapter.write(file, data);

        // If we have lingering session data in settings, clear it
        if (cachedSettings.sessions.length !== 0) {
          const emptySessions: WordCountSession[] = [];
          pluginSettings.update((s) => {
            const toReturn = {
              ...s,
              sessions: emptySessions,
            };
            this.cachedSettings = toReturn;
            return toReturn;
          });
          await this.saveSettings();
        }
      }
    }, 3000);
    this.unsubscribeSessions = sessions.subscribe((s) => {
      if (!get(initialized)) {
        return;
      }

      saveSessions(s);
    });

    this.unsubscribeGoalNotification = derived(
      [goalProgress, pluginSettings, selectedDraft, activeFile],
      (stores) => stores
    ).subscribe(
      ([$goalProgress, $pluginSettings, $selectedDraft, $activeFile]) => {
        if ($goalProgress >= 1 && $pluginSettings.notifyOnGoal) {
          let target: string | null = null;
          if ($pluginSettings.applyGoalTo === "all") {
            target = "all";
          } else if (
            $pluginSettings.applyGoalTo === "project" &&
            $selectedDraft
          ) {
            target = `draft::${$selectedDraft.vaultPath}`;
          } else if ($pluginSettings.applyGoalTo === "note") {
            if ($selectedDraft && $selectedDraft.format === "single") {
              target = `note::${$selectedDraft.vaultPath}`;
            } else if (
              $selectedDraft &&
              $selectedDraft.format === "scenes" &&
              $activeFile
            ) {
              target = `note::${$activeFile.path}`;
            }
          }
          if (
            target &&
            !writingSessionTracker.goalsNotifiedFor.has(target)
          ) {
            writingSessionTracker.goalsNotifiedFor.add(target);
            new Notice("Writing goal met!");
          }
        }
      }
    );

    this.initLeaf();
    initialized.set(true);
  }

  initLeaf(): void {
    if (
      this.app.workspace.getLeavesOfType(VIEW_TYPE_LONGFORM_EXPLORER).length
    ) {
      return;
    }
    this.app.workspace.getLeftLeaf(false).setViewState({
      type: VIEW_TYPE_LONGFORM_EXPLORER,
    });
  }

  private watchProjects(): void {
    const userScriptObserver = this.userScriptObserver;
    const storeVaultSync = this.storeVaultSync;
    const writingSessionTracker = this.writingSessionTracker;
    if (!userScriptObserver || !storeVaultSync || !writingSessionTracker) {
      return;
    }

    // USER SCRIPTS
    this.registerEvent(
      this.app.vault.on(
        "modify",
        userScriptObserver.fileEventCallback.bind(userScriptObserver)
      )
    );

    this.registerEvent(
      this.app.vault.on("create", (file) => {
        userScriptObserver.fileEventCallback.bind(userScriptObserver)(file);
      })
    );

    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        userScriptObserver.fileEventCallback.bind(userScriptObserver)(file);
      })
    );

    this.registerEvent(
      this.app.vault.on("rename", (file, _oldPath) => {
        userScriptObserver.fileEventCallback.bind(userScriptObserver)(file);
      })
    );

    // STORE-VAULT SYNC
    storeVaultSync.discoverDrafts();

    this.registerEvent(
      this.app.metadataCache.on(
        "changed",
        storeVaultSync.fileMetadataChanged.bind(storeVaultSync)
      )
    );

    this.registerEvent(
      this.app.vault.on(
        "create",
        storeVaultSync.fileCreated.bind(storeVaultSync)
      )
    );

    this.registerEvent(
      this.app.vault.on(
        "delete",
        storeVaultSync.fileDeleted.bind(storeVaultSync)
      )
    );

    this.registerEvent(
      this.app.vault.on(
        "rename",
        storeVaultSync.fileRenamed.bind(storeVaultSync)
      )
    );

    // WORD COUNTS
    this.registerEvent(
      this.app.vault.on(
        "modify",
        writingSessionTracker.fileModified.bind(writingSessionTracker)
      )
    );

    this.registerEvent(
      this.app.vault.on("create", (file) => {
        writingSessionTracker.debouncedCountDraftContaining.bind(
          writingSessionTracker
        )(file);
      })
    );

    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        writingSessionTracker.debouncedCountDraftContaining.bind(
          writingSessionTracker
        )(file);
      })
    );

    this.registerEvent(
      this.app.vault.on("rename", (file, _oldPath) => {
        writingSessionTracker.debouncedCountDraftContaining.bind(
          writingSessionTracker
        )(file);
      })
    );
  }

  private styleLongformLeaves(allDrafts: Draft[] = get(drafts)) {
    this.app.workspace.getLeavesOfType("markdown").forEach((leaf) => {
      if (leaf.view instanceof FileView && leaf.view.file) {
        const draft = draftForPath(leaf.view.file.path, allDrafts);
        if (draft) {
          leaf.view.containerEl.classList.add(LONGFORM_LEAF_CLASS);
        } else {
          leaf.view.containerEl.classList.remove(LONGFORM_LEAF_CLASS);
        }
      }

      // @ts-ignore
      const leafId = leaf.id;
      if (leafId) {
        leaf.view.containerEl.dataset.leafId = leafId;
      }
    });
  }
}
