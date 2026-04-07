import { promises as fs } from "node:fs";
import * as path from "node:path";
import { spawn } from "node:child_process";

import { App, MarkdownView, TFile, normalizePath } from "obsidian";

import { runCodexTranslation } from "./codex";
import {
	asString,
	buildSiblingTranslationPath,
	computeSourceHash,
	composeMarkdown,
	dirnamePosix,
	ensureVaultFolder,
	expandHome,
	formatGlossaries,
	getVaultBasePath,
	isTranslationDocument,
	nowIsoString,
	parseSkillSource,
	renderManagedSkillMarkdown,
	sanitizeSkillId,
	splitFrontmatter,
	translationStatusFromFrontmatter,
} from "./helpers";
import { TextInputModal } from "./modals";
import { GlossaryFile, ParsedNoteDocument, SkillSpec, TranslationProfile, TranslationStatus, VaultTranslatorSettings } from "./types";

interface VaultTranslatorServiceOptions {
	app: App;
	getSettings: () => VaultTranslatorSettings;
	notice: (message: string) => void;
}

export class VaultTranslatorService {
	constructor(private readonly options: VaultTranslatorServiceOptions) {}

	async syncTranslationSkills(showNotice: boolean): Promise<SkillSpec[]> {
		await this.ensureVaultConfigFolders();

		const sourceDir = this.getVaultConfigPath("skills");
		const vaultRoot = this.getVaultBasePathOrThrow();
		const sourceDirFs = path.join(vaultRoot, sourceDir);
		const codexSkillsRoot = path.join(
			expandHome(this.settings.codexSkillsRoot),
			this.settings.codexSkillNamespace,
		);

		await fs.mkdir(codexSkillsRoot, { recursive: true });

		const sourceEntries = await fs.readdir(sourceDirFs, { withFileTypes: true });
		const markdownFiles = sourceEntries.filter((entry) => entry.isFile() && entry.name.endsWith(".md"));
		const skills: SkillSpec[] = [];
		for (const entry of markdownFiles) {
			const sourceFsPath = path.join(sourceDirFs, entry.name);
			const sourceVaultPath = normalizePath(`${sourceDir}/${entry.name}`);
			const text = await fs.readFile(sourceFsPath, "utf8");
			const skill = parseSkillSource(text, sourceVaultPath);
			skills.push(skill);
			const skillDir = path.join(codexSkillsRoot, sanitizeSkillId(skill.id));
			await fs.mkdir(skillDir, { recursive: true });
			await fs.writeFile(path.join(skillDir, "SKILL.md"), renderManagedSkillMarkdown(skill), "utf8");
		}

		const expected = new Set(skills.map((skill) => sanitizeSkillId(skill.id)));
		const existingEntries = await fs.readdir(codexSkillsRoot, { withFileTypes: true });
		for (const entry of existingEntries) {
			if (!entry.isDirectory()) {
				continue;
			}
			if (!expected.has(entry.name)) {
				await fs.rm(path.join(codexSkillsRoot, entry.name), { recursive: true, force: true });
			}
		}

		if (showNotice) {
			this.options.notice(`Synced ${skills.length} translation skill(s) to ${codexSkillsRoot}`);
		}
		return skills;
	}

	async translateCurrentNote(file: TFile): Promise<void> {
		if (!(await this.validateEnvironment(true))) {
			return;
		}

		const current = await this.readNoteDocument(file);
		if (isTranslationDocument(current.frontmatter)) {
			await this.refreshTranslation(file);
			return;
		}

		await this.translateSourceNote(file);
	}

	async refreshTranslation(file: TFile): Promise<void> {
		if (!(await this.validateEnvironment(true))) {
			return;
		}

		const current = await this.readNoteDocument(file);
		if (isTranslationDocument(current.frontmatter)) {
			const sourcePath = asString(current.frontmatter.translation_of);
			if (!sourcePath) {
				this.options.notice("Translation note is missing translation_of.");
				return;
			}

			const source = this.options.app.vault.getAbstractFileByPath(sourcePath);
			if (!(source instanceof TFile)) {
				this.options.notice(`Source note not found: ${sourcePath}`);
				return;
			}

			const profileId = asString(current.frontmatter.translator_profile) ?? this.settings.defaultProfileId;
			const skillId = asString(current.frontmatter.translator_skill) ?? this.settings.defaultSkillId;
			await this.translateSourceNote(source, file.path, profileId, skillId);
			return;
		}

		await this.translateSourceNote(file);
	}

	async openPairedTranslation(file: TFile): Promise<void> {
		const current = await this.readNoteDocument(file);
		if (isTranslationDocument(current.frontmatter)) {
			const sourcePath = asString(current.frontmatter.translation_of);
			if (!sourcePath) {
				this.options.notice("Translation note is missing translation_of.");
				return;
			}
			const source = this.options.app.vault.getAbstractFileByPath(sourcePath);
			if (source instanceof TFile) {
				await this.options.app.workspace.getLeaf(true).openFile(source);
				return;
			}
			this.options.notice(`Source note not found: ${sourcePath}`);
			return;
		}

		const profile = await this.loadProfile();
		const preferredPath = buildSiblingTranslationPath(file, profile.targetLanguage);
		const preferred = this.options.app.vault.getAbstractFileByPath(preferredPath);
		if (preferred instanceof TFile) {
			await this.options.app.workspace.getLeaf(true).openFile(preferred);
			return;
		}

		const siblings = this.findTranslationSiblings(file);
		if (siblings.length > 0) {
			await this.options.app.workspace.getLeaf(true).openFile(siblings[0]);
			return;
		}

		this.options.notice(`No sibling translation found for ${file.path}`);
	}

	async markTranslationReviewed(file: TFile): Promise<void> {
		const current = await this.readNoteDocument(file);
		if (!isTranslationDocument(current.frontmatter)) {
			this.options.notice("Current note is not a translation note.");
			return;
		}

		const nextFrontmatter = {
			...current.frontmatter,
			translation_status: "reviewed",
			reviewed_at: nowIsoString(),
		};
		await this.options.app.vault.modify(file, composeMarkdown(nextFrontmatter, current.body));
		this.options.notice(`Marked ${file.basename} as reviewed`);
	}

	async batchTranslateFolder(defaultFolder: string): Promise<void> {
		if (!(await this.validateEnvironment(true))) {
			return;
		}

		const folder = await new TextInputModal(this.options.app, {
			title: "Batch translate folder",
			placeholder: "Vault-relative folder path",
			value: defaultFolder,
			buttonText: "Translate",
		}).openAndGetValue();

		if (folder === null) {
			return;
		}

		const normalizedFolder = normalizePath(folder.trim());
		const markdownFiles = this.options.app.vault.getMarkdownFiles().filter((file) => {
			const parentPath = file.parent?.path ?? "";
			return parentPath === normalizedFolder || parentPath.startsWith(`${normalizedFolder}/`);
		});

		const sourceFiles: TFile[] = [];
		for (const file of markdownFiles) {
			const parsed = await this.readNoteDocument(file);
			if (!isTranslationDocument(parsed.frontmatter)) {
				sourceFiles.push(file);
			}
		}

		if (sourceFiles.length === 0) {
			this.options.notice(`No source notes found in ${normalizedFolder}`);
			return;
		}

		await this.syncTranslationSkills(false);
		const concurrency = Math.max(1, this.settings.maxConcurrentBatchJobs);
		let translated = 0;
		let failed = 0;

		for (let index = 0; index < sourceFiles.length; index += concurrency) {
			const slice = sourceFiles.slice(index, index + concurrency);
			const results = await Promise.allSettled(slice.map((file) => this.translateSourceNote(file, undefined, undefined, undefined, false)));
			for (const result of results) {
				if (result.status === "fulfilled") {
					translated += 1;
				} else {
					failed += 1;
				}
			}
		}

		this.options.notice(`Batch translation finished: translated=${translated}, failed=${failed}, folder=${normalizedFolder}`);
	}

	async translateSelection(selection: string, cursor: { line: number; ch: number }, editor: MarkdownView["editor"]): Promise<void> {
		if (!(await this.validateEnvironment(true))) {
			return;
		}
		const trimmed = selection.trim();
		if (!trimmed) {
			this.options.notice("Select some text before translating.");
			return;
		}

		const profile = await this.loadProfile();
		const skill = await this.loadSkillSpec(profile.defaultSkillId ?? this.settings.defaultSkillId);
		const glossaries = await this.loadGlossaries(profile.glossaryIds);
		await this.syncTranslationSkills(false);

		const prompt = this.buildSelectionPrompt(trimmed, profile, skill, glossaries);
		const result = await runCodexTranslation({
			codexPath: this.settings.codexPath,
			cwd: this.getVaultBasePathOrThrow(),
			prompt,
			timeoutMs: this.settings.executionTimeoutMs,
			model: profile.codexModel,
			profile: profile.codexProfile,
		});

		editor.replaceRange(`\n\n${result.translated_markdown.trim()}`, cursor);
		this.options.notice(`Inserted translated selection (${profile.targetLanguage})`);
	}

	async updateOpenedTranslationStatus(file: TFile): Promise<void> {
		const parsed = await this.readNoteDocument(file);
		if (!isTranslationDocument(parsed.frontmatter)) {
			return;
		}

		const sourcePath = asString(parsed.frontmatter.translation_of);
		if (!sourcePath) {
			return;
		}

		const source = this.options.app.vault.getAbstractFileByPath(sourcePath);
		if (!(source instanceof TFile)) {
			return;
		}

		const profile = await this.loadProfile(asString(parsed.frontmatter.translator_profile) ?? this.settings.defaultProfileId);
		const skill = await this.loadSkillSpec(asString(parsed.frontmatter.translator_skill) ?? this.settings.defaultSkillId);
		const glossaries = await this.loadGlossaries(profile.glossaryIds);
		const sourceDocument = await this.readNoteDocument(source);
		const expectedHash = computeSourceHash(sourceDocument.body, profile, skill, glossaries);
		const storedHash = asString(parsed.frontmatter.source_hash);
		if (!storedHash) {
			return;
		}

		const status = translationStatusFromFrontmatter(parsed.frontmatter);
		const shouldBeStale = storedHash !== expectedHash;
		let nextStatus: TranslationStatus | null = null;
		if (shouldBeStale && status !== "stale") {
			nextStatus = "stale";
		} else if (!shouldBeStale && status === "stale") {
			nextStatus = asString(parsed.frontmatter.reviewed_at) ? "reviewed" : "fresh";
		}

		if (!nextStatus) {
			return;
		}

		const nextFrontmatter = { ...parsed.frontmatter, translation_status: nextStatus };
		await this.options.app.vault.modify(file, composeMarkdown(nextFrontmatter, parsed.body));
	}

	private get settings(): VaultTranslatorSettings {
		return this.options.getSettings();
	}

	async validateEnvironment(showNotice: boolean): Promise<boolean> {
		const basePath = getVaultBasePath(this.options.app);
		if (!basePath) {
			if (showNotice) {
				this.options.notice("Vault Translator requires a local filesystem vault.");
			}
			return false;
		}

		try {
			await this.ensureVaultConfigFolders();
			await this.checkCodexBinary();
			return true;
		} catch (error) {
			if (showNotice) {
				this.options.notice(this.errorMessage(error));
			}
			return false;
		}
	}

	private async checkCodexBinary(): Promise<void> {
		await new Promise<void>((resolve, reject) => {
			const child = spawn(this.settings.codexPath, ["--version"], { stdio: "ignore" });
			child.on("error", reject);
			child.on("close", (code) => {
				if (code === 0) {
					resolve();
					return;
				}
				reject(new Error(`Codex exited with status ${code}`));
			});
		});
	}

	private async translateSourceNote(
		sourceFile: TFile,
		explicitTargetPath?: string,
		explicitProfileId?: string,
		explicitSkillId?: string,
		showNotice = true,
	): Promise<void> {
		const profile = await this.loadProfile(explicitProfileId);
		const skill = await this.loadSkillSpec(explicitSkillId ?? profile.defaultSkillId ?? this.settings.defaultSkillId);
		const glossaries = await this.loadGlossaries(profile.glossaryIds);
		await this.syncTranslationSkills(false);

		const sourceDocument = await this.readNoteDocument(sourceFile);
		const sourceHash = computeSourceHash(sourceDocument.body, profile, skill, glossaries);
		const prompt = this.buildTranslationPrompt(sourceFile.path, sourceDocument.body, profile, skill, glossaries);
		const result = await runCodexTranslation({
			codexPath: this.settings.codexPath,
			cwd: this.getVaultBasePathOrThrow(),
			prompt,
			timeoutMs: this.settings.executionTimeoutMs,
			model: profile.codexModel,
			profile: profile.codexProfile,
		});

		const targetPath = explicitTargetPath ?? buildSiblingTranslationPath(sourceFile, profile.targetLanguage);
		const targetDir = dirnamePosix(targetPath);
		if (targetDir) {
			await ensureVaultFolder(this.options.app, targetDir);
		}

		const existingTarget = this.options.app.vault.getAbstractFileByPath(targetPath);
		let existingDocument: ParsedNoteDocument = { frontmatter: {}, body: "", hasFrontmatter: false };
		if (existingTarget instanceof TFile) {
			existingDocument = await this.readNoteDocument(existingTarget);
		}

		const nextFrontmatter = profile.preserveFrontmatter === false ? {} : { ...sourceDocument.frontmatter };
		const existingStatus = translationStatusFromFrontmatter(existingDocument.frontmatter);
		const translatedBody = result.translated_markdown.trim() + "\n";
		const keepReviewed = existingStatus === "reviewed" && existingDocument.body.trim() === translatedBody.trim();

		nextFrontmatter.language = profile.targetLanguage;
		nextFrontmatter.translation_of = sourceFile.path;
		nextFrontmatter.translation_status = keepReviewed ? "reviewed" : "fresh";
		nextFrontmatter.translator_profile = profile.id;
		nextFrontmatter.translator_skill = skill.id;
		nextFrontmatter.source_hash = sourceHash;
		nextFrontmatter.translated_at = nowIsoString();
		if (keepReviewed && asString(existingDocument.frontmatter.reviewed_at)) {
			nextFrontmatter.reviewed_at = existingDocument.frontmatter.reviewed_at;
		} else {
			delete nextFrontmatter.reviewed_at;
		}

		const nextContent = composeMarkdown(nextFrontmatter, translatedBody);
		let targetFile: TFile;
		if (existingTarget instanceof TFile) {
			await this.options.app.vault.modify(existingTarget, nextContent);
			targetFile = existingTarget;
		} else {
			targetFile = await this.options.app.vault.create(targetPath, nextContent);
		}

		if (showNotice) {
			const warningSuffix = result.warnings.length > 0 ? ` Warnings: ${result.warnings.join("; ")}` : "";
			this.options.notice(`Translated ${sourceFile.basename} -> ${targetFile.basename}.${warningSuffix}`);
		}

		if (this.settings.openTranslatedNoteAfterCreate) {
			await this.options.app.workspace.getLeaf(true).openFile(targetFile);
		}
	}

	private async loadProfile(profileId?: string): Promise<TranslationProfile> {
		const id = profileId ?? this.settings.defaultProfileId;
		const profilePath = this.getVaultConfigPath(`profiles/${id}.json`);
		const text = await this.options.app.vault.adapter.read(profilePath);
		const parsed = JSON.parse(text) as TranslationProfile;
		if (!parsed.id || !parsed.targetLanguage) {
			throw new Error(`Invalid translation profile: ${profilePath}`);
		}
		return parsed;
	}

	private async loadGlossaries(profileGlossaryIds?: string[]): Promise<GlossaryFile[]> {
		const ids = profileGlossaryIds && profileGlossaryIds.length > 0
			? profileGlossaryIds
			: (this.settings.defaultGlossaryId ? [this.settings.defaultGlossaryId] : []);

		const glossaries: GlossaryFile[] = [];
		for (const id of ids) {
			const glossaryPath = this.getVaultConfigPath(`glossaries/${id}.json`);
			const text = await this.options.app.vault.adapter.read(glossaryPath);
			const parsed = JSON.parse(text) as GlossaryFile;
			if (!parsed.id || !Array.isArray(parsed.entries)) {
				throw new Error(`Invalid glossary: ${glossaryPath}`);
			}
			glossaries.push(parsed);
		}
		return glossaries;
	}

	private async loadSkillSpec(skillId?: string): Promise<SkillSpec> {
		const id = skillId ?? this.settings.defaultSkillId;
		const skillPath = this.getVaultConfigPath(`skills/${id}.md`);
		const text = await this.options.app.vault.adapter.read(skillPath);
		return parseSkillSource(text, skillPath);
	}

	private async ensureVaultConfigFolders(): Promise<void> {
		await ensureVaultFolder(this.options.app, this.getVaultConfigPath("profiles"));
		await ensureVaultFolder(this.options.app, this.getVaultConfigPath("glossaries"));
		await ensureVaultFolder(this.options.app, this.getVaultConfigPath("skills"));
	}

	private getVaultConfigPath(relativePath: string): string {
		return normalizePath(`${this.settings.vaultConfigFolder}/${relativePath}`.replace(/\/+/g, "/"));
	}

	private getVaultBasePathOrThrow(): string {
		const basePath = getVaultBasePath(this.options.app);
		if (!basePath) {
			throw new Error("Vault Translator requires a local filesystem vault.");
		}
		return basePath;
	}

	private async readNoteDocument(file: TFile): Promise<ParsedNoteDocument> {
		const text = await this.options.app.vault.cachedRead(file);
		return splitFrontmatter(text);
	}

	private findTranslationSiblings(sourceFile: TFile): TFile[] {
		const prefix = `${sourceFile.basename}.`;
		return this.options.app.vault.getMarkdownFiles().filter((candidate) => {
			if (candidate.path === sourceFile.path) {
				return false;
			}
			if (candidate.parent?.path !== sourceFile.parent?.path) {
				return false;
			}
			return candidate.basename.startsWith(prefix);
		});
	}

	private buildTranslationPrompt(
		sourcePath: string,
		sourceBody: string,
		profile: TranslationProfile,
		skill: SkillSpec,
		glossaries: GlossaryFile[],
	): string {
		return [
			"You are translating a Markdown note for an Obsidian vault.",
			"",
			"Return JSON matching the provided schema and nothing else.",
			"",
			`Source note path: ${sourcePath}`,
			`Target language: ${profile.targetLanguage}`,
			`Source language policy: ${profile.sourceLanguage ?? "auto-detect"}`,
			"",
			"Important constraints:",
			"- The plugin handles YAML frontmatter separately. Translate only the Markdown body.",
			`- Preserve headings: ${profile.preserveHeadings !== false}`,
			`- Preserve code fences exactly: ${profile.preserveCodeFences !== false}`,
			`- Preserve inline code exactly: ${profile.preserveInlineCode !== false}`,
			`- Preserve markdown link destinations exactly: ${profile.preserveMarkdownLinks !== false}`,
			`- Preserve HTML comments: ${profile.preserveComments !== false}`,
			"- Keep tables, lists, blockquotes, and callouts structurally intact.",
			"- Do not invent sections, metadata, or explanatory wrappers.",
			"",
			"Selected translation skill:",
			skill.body.trim(),
			"",
			"Glossary:",
			formatGlossaries(glossaries),
			"",
			"Additional profile instructions:",
			profile.extraInstructions ?? "None.",
			"",
			"Markdown body to translate:",
			"```markdown",
			sourceBody.trim(),
			"```",
		].join("\n");
	}

	private buildSelectionPrompt(
		selection: string,
		profile: TranslationProfile,
		skill: SkillSpec,
		glossaries: GlossaryFile[],
	): string {
		return [
			"You are translating a Markdown fragment for an Obsidian vault.",
			"",
			"Return JSON matching the provided schema and nothing else.",
			"",
			`Target language: ${profile.targetLanguage}`,
			`Source language policy: ${profile.sourceLanguage ?? "auto-detect"}`,
			"",
			"Important constraints:",
			"- Preserve markdown syntax and inline formatting.",
			"- Preserve code fences and inline code exactly.",
			"- Preserve markdown link destinations exactly.",
			"- Do not wrap the result in commentary.",
			"",
			"Selected translation skill:",
			skill.body.trim(),
			"",
			"Glossary:",
			formatGlossaries(glossaries),
			"",
			"Fragment to translate:",
			"```markdown",
			selection.trim(),
			"```",
		].join("\n");
	}

	private errorMessage(error: unknown): string {
		return error instanceof Error ? error.message : String(error);
	}
}
