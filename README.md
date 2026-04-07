# Obsidian Vault Translator

Vault-aware translation workflows for Obsidian notes. Vault Translator creates
paired translation notes, refreshes stale translations, translates selections or
entire folders, and syncs vault-defined translation skills to the local Codex
skills directory.

## Requirements

- Obsidian `1.5.0+` on desktop
- A local filesystem vault
- A local `codex` executable available on `PATH` or configured explicitly in
  plugin settings
- A vault-level translator config folder, by default `.translator/`

Vault Translator depends on the local Codex CLI for translation jobs. The repo
includes example translator assets under [`examples/.translator`](examples/.translator).

## What it does

- Translates the current note into a paired sibling note
- Refreshes an existing translation note from its source note
- Translates a selected text fragment in-place
- Batch-translates a vault folder
- Tracks translation metadata and review state in frontmatter
- Opens paired source / translation notes
- Syncs vault-defined translator skills into the Codex skills root

## Commands

- `Translate current note`
- `Translate selection`
- `Refresh translation`
- `Open paired translation`
- `Batch translate folder`
- `Mark translation as reviewed`
- `Sync translation skills to Codex`
- `Open translator settings`

## Quick start

1. Place this repo in your vault under `.obsidian/plugins/vault-translator`
   or copy the built `main.js`, `manifest.json`, and `styles.css` there.
2. Enable the plugin in **Settings -> Community plugins**.
3. Copy [`examples/.translator`](examples/.translator) into the root of your
   vault, or point the plugin at your own translator config folder.
4. Open plugin settings and confirm the `codex` path, skill namespace, and
   default profile / glossary / skill ids.
5. Open a note and run `Translate current note`.

## Settings

- `codex` executable path
- Codex skills root
- Codex skill namespace
- Vault config folder
- Default profile, glossary, and skill ids
- Timeout and batch concurrency
- Whether to open the translated note automatically
- Notices on success and warning paths

## Example config

The example `.translator` folder includes:

- `profiles/default-en.json`
- `profiles/default-sr.json`
- `profiles/english-to-serbian-tech.json`
- `profiles/serbian-to-english-tech.json`
- `glossaries/default.json`
- `skills/docs-preserve-structure.md`
- `skills/english-to-serbian-tech-translator.md`
- `skills/serbian-to-english-tech-translator.md`

These are examples, not hard requirements. The plugin works with any profile,
glossary, and skill ids that match the expected file layout.

## Architecture

The plugin reads the source note, resolves the configured translation profile,
skill, and glossaries, then executes a structured Codex translation run. It
writes the translated markdown back into a sibling note and records translation
status in frontmatter. Managed skill sync writes vault-authored skills into the
global Codex skills directory under a configurable namespace.

## Status

This repo is extracted from a working local plugin and packaged as a standalone
public project. It is desktop-only because it depends on a local CLI workflow
and local filesystem access. It is not yet prepared for Community Plugins
submission.

## Screenshots

- TODO: paired translation workflow
- TODO: selection translation example
- TODO: skill sync and settings screen
