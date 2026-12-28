<script lang="ts">
  import { normalizePath, type TFolder } from "obsidian";
  import { getContext } from "svelte";
  import Icon from "../../components/Icon.svelte";

  export let parent: TFolder;
  let type: "scenes" | "single" = "scenes";

  let title: string;
  let valid = false;
  let draftPath: string;
  const regex = /[:\\\/]/;
  $: {
    valid = !!title && !regex.test(title);
    if (valid) {
      if (type === "scenes") {
        draftPath = normalizePath(`${parent.path}/${title}/Index.md`);
      } else {
        draftPath = normalizePath(`${parent.path}/${title}.md`);
      }
    }
  }

  const createProject: (
    format: "scenes" | "single",
    title: string,
    path: string
  ) => Promise<void> = getContext("createProject");
  function onCreateProject() {
    createProject(type, title, draftPath);
  }

  const typeOptions = [
    {
      value: "scenes",
      icon: "files",
      name: "Multi",
      desc: "Write a novel or screenplay as separate scene notes, then combine them in order.",
      files: "Creates a folder and an index file.",
    },
    {
      value: "single",
      icon: "file-text",
      name: "Single",
      desc: "Write a short story or essay from start to finish in one note.",
      files: "Creates one file, with no folder.",
    },
  ];
</script>

<div class="new-project">
  <fieldset role="radiogroup">
    <legend class="field-label">Project type</legend>
    <div class="type-options">
      {#each typeOptions as { value, icon, name, desc, files } (value)}
        <label class="type-option">
          <input
            type="radio"
            name="longform-new-project-type"
            {value}
            aria-labelledby={`longform-type-${value}-name`}
            aria-describedby={`longform-type-${value}-desc longform-type-${value}-files`}
            bind:group={type}
          />
          <span class="type-card">
            <span class="type-header">
              <span class="type-name" id={`longform-type-${value}-name`}
                >{name}</span
              >
              <span class="type-icon" aria-hidden="true"
                ><Icon iconName={icon} /></span
              >
            </span>
            <span class="type-desc" id={`longform-type-${value}-desc`}
              >{desc}</span
            >
            <span class="type-files" id={`longform-type-${value}-files`}
              >{files}</span
            >
          </span>
        </label>
      {/each}
    </div>
  </fieldset>
  <div>
    <label class="field-label" for="longform-new-project-title">Title</label>
    <input
      id="longform-new-project-title"
      type="text"
      placeholder="My Project Title"
      bind:value={title}
      on:keydown={(e) => {
        if (e.key === "Enter") {
          onCreateProject();
        }
      }}
    />
  </div>
  {#if valid}
    <div class="project-creation-container">
      <p class="target-path">Path · {draftPath}</p>
      <button type="button" class="mod-cta" on:click={onCreateProject}
        >Create</button
      >
    </div>
  {/if}
</div>

<style>
  .new-project {
    display: flex;
    flex-direction: column;
    gap: var(--size-4-6);
    overflow-wrap: anywhere;
  }

  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }

  .field-label {
    display: block;
    margin-bottom: var(--size-4-2);
    padding: 0;
    color: var(--text-muted);
    font-size: var(--font-ui-smaller);
    font-weight: var(--font-semibold);
  }

  /* Two columns that stack when the modal is too narrow for both. */
  .type-options {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
    gap: var(--size-4-3);
  }

  .type-option {
    position: relative;
    display: flex;
    cursor: pointer;
  }

  .type-option input {
    position: absolute;
    /* Centered on the header row, inside the card's border and padding. */
    top: calc(
      var(--border-width) + var(--size-4-4) +
        (var(--size-4-5) - var(--checkbox-size)) / 2
    );
    inset-inline-start: calc(var(--border-width) + var(--size-4-4));
    margin: 0;
    cursor: inherit;
  }

  .type-card {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--size-4-2);
    min-width: 0;
    padding: var(--size-4-4);
    border: var(--border-width) solid var(--background-modifier-border);
    border-radius: var(--radius-m);
    color: var(--text-muted);
    font-size: var(--font-ui-small);
    line-height: var(--line-height-normal);
  }

  .type-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--size-4-2);
    height: var(--size-4-5);
    padding-inline-start: calc(var(--checkbox-size) + var(--size-4-2));
  }

  .type-name {
    color: var(--text-normal);
    font-size: var(--font-ui-medium);
    font-weight: var(--font-semibold);
  }

  .type-icon {
    --icon-size: var(--size-4-5);
    display: flex;
    flex-shrink: 0;
  }

  /* Lines up across both cards when one description is longer. */
  .type-files {
    margin-top: auto;
    font-size: var(--font-ui-smaller);
  }

  .type-option:hover .type-card {
    border-color: var(--background-modifier-border-focus);
  }

  .type-option:active .type-card {
    background-color: var(--background-modifier-hover);
  }

  .type-option input:checked + .type-card {
    border-color: var(--interactive-accent);
    background-color: var(--background-modifier-active-hover);
  }

  .type-option input:checked + .type-card .type-icon {
    color: var(--interactive-accent);
  }

  /* One ring, drawn over the card's own border, instead of a ring on the radio. */
  .type-option input:focus-visible {
    box-shadow: none;
  }

  .type-option input:focus-visible + .type-card {
    outline: 2px solid var(--interactive-accent);
    outline-offset: calc(-1 * var(--border-width));
  }

  input[type="text"] {
    width: 100%;
    font-size: var(--h2-size);
    height: var(--size-4-12);
    padding: var(--size-4-2) var(--size-4-3);
  }

  .project-creation-container {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--size-4-4);
  }

  .target-path {
    flex: 1 1 14rem;
    min-width: 0;
    margin: 0;
    color: var(--text-muted);
    font-size: var(--font-ui-smaller);
    line-height: var(--line-height-normal);
  }

  .project-creation-container button {
    margin: 0;
  }
</style>
