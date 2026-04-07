---
id: docs-preserve-structure
name: Docs Preserve Structure
description: Translate technical Markdown while preserving structure, links, and code.
version: 1
---

Translate the provided Markdown into the requested target language.

Rules:
- Preserve heading levels and section order.
- Preserve fenced code blocks exactly.
- Preserve inline code exactly.
- Preserve markdown link destinations exactly.
- Preserve tables, lists, blockquotes, and callout structure.
- Preserve glossary terms marked as KEEP exactly.
- Do not invent sections, metadata, summaries, or wrappers.
- Use natural technical language for prose, but prefer consistency over flair.
