import { App, FileSystemAdapter, TFile, normalizePath, parseYaml, stringifyYaml } from "obsidian";
import { createHash } from "node:crypto";
import * as path from "node:path";
import * as os from "node:os";

import { GlossaryFile, ParsedNoteDocument, SkillSpec, TranslationProfile, TranslationStatus } from "./types";

export function splitFrontmatter(text: string): ParsedNoteDocument {
	if (!text.startsWith("---\n")) {
		return { frontmatter: {}, body: text, hasFrontmatter: false };
	}

	const endMarker = "\n---\n";
	const endIndex = text.indexOf(endMarker, 4);
	if (endIndex === -1) {
		return { frontmatter: {}, body: text, hasFrontmatter: false };
	}

	const rawFrontmatter = text.slice(4, endIndex);
	const body = text.slice(endIndex + endMarker.length);

	try {
		const parsed = parseYaml(rawFrontmatter);
		return {
			frontmatter: isPlainObject(parsed) ? parsed : {},
			body,
			hasFrontmatter: true,
		};
	} catch {
		return { frontmatter: {}, body: text, hasFrontmatter: false };
	}
}

export function composeMarkdown(frontmatter: Record<string, unknown>, body: string): string {
	const normalizedBody = body.replace(/^\n+/, "").replace(/\s+$/, "") + "\n";
	if (Object.keys(frontmatter).length === 0) {
		return normalizedBody;
	}

	const yaml = stringifyYaml(frontmatter).trim();
	return `---\n${yaml}\n---\n\n${normalizedBody}`;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
	return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function asString(value: unknown): string | null {
	return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function asStringArray(value: unknown): string[] {
	if (Array.isArray(value)) {
		return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
	}
	return [];
}

export function sha256Hex(value: string): string {
	return createHash("sha256").update(value).digest("hex");
}

export function expandHome(inputPath: string): string {
	if (inputPath === "~") {
		return os.homedir();
	}
	if (inputPath.startsWith("~/")) {
		return path.join(os.homedir(), inputPath.slice(2));
	}
	return inputPath;
}

export function getVaultBasePath(app: App): string | null {
	if (app.vault.adapter instanceof FileSystemAdapter) {
		return app.vault.adapter.getBasePath();
	}
	return null;
}

export function dirnamePosix(filePath: string): string {
	const normalized = normalizePath(filePath);
	const index = normalized.lastIndexOf("/");
	return index === -1 ? "" : normalized.slice(0, index);
}

export function buildSiblingTranslationPath(sourceFile: TFile, language: string): string {
	const parentPath = sourceFile.parent?.path ?? "";
	const suffix = `${sourceFile.basename}.${language}.${sourceFile.extension}`;
	return parentPath ? normalizePath(`${parentPath}/${suffix}`) : suffix;
}

export async function ensureVaultFolder(app: App, folderPath: string): Promise<void> {
	const normalized = normalizePath(folderPath);
	if (!normalized) {
		return;
	}

	const segments = normalized.split("/").filter(Boolean);
	let current = "";
	for (const segment of segments) {
		current = current ? normalizePath(`${current}/${segment}`) : segment;
		if (!app.vault.getAbstractFileByPath(current)) {
			await app.vault.createFolder(current);
		}
	}
}

export function parseSkillSource(text: string, sourcePath: string): SkillSpec {
	const parsed = splitFrontmatter(text);
	const frontmatter = parsed.frontmatter;
	const filename = path.basename(sourcePath, path.extname(sourcePath));
	const id = sanitizeSkillId(asString(frontmatter.id) ?? filename);
	const name = asString(frontmatter.name) ?? humanizeId(id);
	const description = asString(frontmatter.description) ?? undefined;
	const version = asString(frontmatter.version) ?? undefined;
	const body = parsed.body.trim();

	if (!body) {
		throw new Error(`Skill file is empty: ${sourcePath}`);
	}

	return {
		id,
		name,
		description,
		version,
		body,
		sourcePath,
	};
}

export function sanitizeSkillId(value: string): string {
	const normalized = value.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-");
	return normalized.replace(/^-|-$/g, "") || "skill";
}

export function humanizeId(value: string): string {
	return value
		.split("-")
		.filter(Boolean)
		.map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
		.join(" ");
}

export function renderManagedSkillMarkdown(skill: SkillSpec): string {
	const frontmatter = {
		name: `obsidian-translator/${skill.id}`,
		description: skill.description ?? `Managed by Vault Translator from ${skill.sourcePath}`,
	};

	const yaml = stringifyYaml(frontmatter).trim();
	const descriptionBlock = skill.description ? `${skill.description}\n\n` : "";
	const versionBlock = skill.version ? `Version: ${skill.version}\n\n` : "";

	return [
		"---",
		yaml,
		"---",
		"",
		"<!-- Managed by Vault Translator. Edit the source vault skill file instead. -->",
		"",
		`# ${skill.name}`,
		"",
		`Source: ${skill.sourcePath}`,
		"",
		descriptionBlock + versionBlock + skill.body.trim(),
		"",
	].join("\n");
}

export function formatGlossaries(glossaries: GlossaryFile[]): string {
	if (glossaries.length === 0) {
		return "No glossary entries.";
	}

	const lines: string[] = [];
	for (const glossary of glossaries) {
		lines.push(`Glossary: ${glossary.name} (${glossary.id})`);
		for (const entry of glossary.entries) {
			if (entry.preserve) {
				lines.push(`- KEEP: ${entry.source}`);
				continue;
			}
			const notePart = entry.notes ? ` (${entry.notes})` : "";
			lines.push(`- ${entry.source} => ${entry.target}${notePart}`);
		}
		lines.push("");
	}
	return lines.join("\n").trim();
}

export function computeSourceHash(
	body: string,
	profile: TranslationProfile,
	skill: SkillSpec,
	glossaries: GlossaryFile[],
): string {
	const relevant = {
		body,
		profile: {
			id: profile.id,
			targetLanguage: profile.targetLanguage,
			sourceLanguage: profile.sourceLanguage ?? null,
			extraInstructions: profile.extraInstructions ?? null,
			preserveFrontmatter: profile.preserveFrontmatter ?? true,
			preserveCodeFences: profile.preserveCodeFences ?? true,
			preserveInlineCode: profile.preserveInlineCode ?? true,
			preserveHeadings: profile.preserveHeadings ?? true,
			preserveMarkdownLinks: profile.preserveMarkdownLinks ?? true,
			preserveComments: profile.preserveComments ?? true,
		},
		skill: {
			id: skill.id,
			body: skill.body,
			version: skill.version ?? null,
		},
		glossaries,
	};

	return sha256Hex(JSON.stringify(relevant));
}

export function nowIsoString(): string {
	return new Date().toISOString();
}

export function translationStatusFromFrontmatter(frontmatter: Record<string, unknown>): TranslationStatus | null {
	const value = asString(frontmatter.translation_status);
	if (value === "fresh" || value === "stale" || value === "reviewed") {
		return value;
	}
	return null;
}

export function isTranslationDocument(frontmatter: Record<string, unknown>): boolean {
	return Boolean(asString(frontmatter.translation_of) && asString(frontmatter.language));
}
