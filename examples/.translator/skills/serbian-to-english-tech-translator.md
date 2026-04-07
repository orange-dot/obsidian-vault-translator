---
id: serbian-to-english-tech-translator
name: Serbian To English Tech Translator
description: Translate Serbian or mixed Serbian-English technical Markdown into clear contemporary English for Obsidian vault notes while preserving structure, links, code, and frontmatter-sensitive literals.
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
- Prefer the English phrase an experienced engineer would naturally write, not a literal Serbian sentence shape.
- Keep ownership, constraints, tradeoffs, and acceptance criteria explicit.
- When backlog prose is vague in Serbian, resolve it into crisp, testable English instead of preserving vagueness mechanically.

4. Respect Obsidian-specific boundaries.
- Do not translate YAML frontmatter keys unless the caller explicitly asks for frontmatter translation.
- Translate prose around links, embeds, and queries, but preserve the syntax and executable parts exactly.
- Preserve Dataview queries, code blocks, plugin config fields, tags, and property names literally unless the user explicitly asks to rename them.

5. Use a modern technical prose style.
- Write in clear, direct, low-drama English.
- Prefer active voice, compact paragraphs, concrete nouns, and strong verbs.
- Avoid hype, filler, and ornamental wording.

## Terminology Guidance

- Translate `zakljucati` as `freeze`, `lock down`, `make explicit`, or `settle`, depending on context.
- Translate `stvarni` as `real`, `actual`, or `concrete`, depending on the contrast in the sentence.
- Prefer `current state`, `current setup`, `working setup`, `source of truth`, `end-to-end`, and `natural workflow` when they fit the local context.
- Keep controlled status vocabularies such as `planned`, `active`, `blocked`, `partial`, `done`, `fresh`, `stale`, and `reviewed` stable when they are already part of the artifact.

## Output Discipline

- Return only the translated artifact unless the caller explicitly asks for notes.
- If notes are requested, mention only non-obvious translation decisions.
