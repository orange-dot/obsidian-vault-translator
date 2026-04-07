---
id: english-to-serbian-tech-translator
name: English To Serbian Tech Translator
description: Translate English technical Markdown into clear Serbian for Obsidian vault notes while preserving structure, links, code, tags, and frontmatter-sensitive literals.
version: 1
---

Use this skill for full-note or fragment translation inside an Obsidian vault.

## Workflow

1. Identify literals before translating.
- Keep code, CLI flags, file paths, URLs, repository names, plugin ids, API names, protocol names, exact status values, tags, and backticked identifiers unchanged.
- Keep canonical product terms in English: Obsidian, Codex, Dataview, Kanban, Graph View, Markdown, frontmatter, vault, wikilink, plugin, workspace.
- In Mermaid diagrams, translate descriptive labels but keep component and service identifiers unchanged.

2. Preserve note shape exactly.
- Keep heading hierarchy, list numbering, checkboxes, tables, callouts, blockquotes, code fences, inline code, comments, and Mermaid blocks intact.
- Keep relative link destinations, wikilink targets, file names, and sibling-file conventions such as `note.sr.md` and `note.en.md` unchanged.
- Do not silently merge, split, reorder, or summarize sections.

3. Translate for engineering meaning.
- Prefer natural contemporary Serbian technical prose, not rigid word-for-word English syntax.
- Make ownership, constraints, tradeoffs, and acceptance criteria explicit.
- Keep backlog prose crisp and testable instead of vague or ornamental.

4. Respect Obsidian-specific boundaries.
- Do not translate YAML frontmatter keys unless the caller explicitly asks for frontmatter translation.
- Translate prose around links, embeds, and queries, but preserve the syntax and executable parts exactly.
- Preserve Dataview queries, code blocks, plugin config fields, tags, and property names literally unless the user explicitly asks to rename them.

5. Use a modern Serbian technical style.
- Write in clear, direct Serbian Latin.
- Prefer short declarative sentences, compact paragraphs, and concrete wording.
- Keep widely adopted engineering terms in English when a Serbian rendering would sound forced or reduce clarity.
- Avoid bureaucratic, academic, or inflated phrasing.

## Terminology Guidance

- Translate `lock down` as `zakljucati`, `precizirati`, or `fiksirati`, depending on context.
- Translate `source of truth` by context, usually `izvor istine` only if it already fits the local document voice; otherwise prefer a more natural Serbian equivalent that keeps the same meaning.
- Prefer `trenutno stanje`, `trenutna postavka`, `radni setup`, `end-to-end`, and `prirodan workflow` when they fit the local context.
- Keep controlled status vocabularies such as `planned`, `active`, `blocked`, `partial`, `done`, `fresh`, `stale`, and `reviewed` stable when they are already part of the artifact.

## Output Discipline

- Return only the translated artifact unless the caller explicitly asks for notes.
- If notes are requested, mention only non-obvious translation decisions.
