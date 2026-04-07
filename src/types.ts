export interface VaultTranslatorSettings {
	codexPath: string;
	codexSkillsRoot: string;
	codexSkillNamespace: string;
	vaultConfigFolder: string;
	defaultProfileId: string;
	defaultGlossaryId: string;
	defaultSkillId: string;
	openTranslatedNoteAfterCreate: boolean;
	showNotices: boolean;
	executionTimeoutMs: number;
	maxConcurrentBatchJobs: number;
}

export interface TranslationProfile {
	id: string;
	name: string;
	targetLanguage: string;
	sourceLanguage?: string;
	codexModel?: string;
	codexProfile?: string;
	defaultSkillId?: string;
	glossaryIds?: string[];
	extraInstructions?: string;
	preserveFrontmatter?: boolean;
	preserveCodeFences?: boolean;
	preserveInlineCode?: boolean;
	preserveHeadings?: boolean;
	preserveMarkdownLinks?: boolean;
	preserveComments?: boolean;
}

export interface GlossaryEntry {
	source: string;
	target: string;
	preserve?: boolean;
	notes?: string;
}

export interface GlossaryFile {
	id: string;
	name: string;
	entries: GlossaryEntry[];
}

export interface SkillSpec {
	id: string;
	name: string;
	description?: string;
	version?: string;
	body: string;
	sourcePath: string;
}

export interface ParsedNoteDocument {
	frontmatter: Record<string, unknown>;
	body: string;
	hasFrontmatter: boolean;
}

export interface CodexTranslationResult {
	translated_markdown: string;
	detected_source_language: string;
	target_language: string;
	preserved_terms: string[];
	warnings: string[];
}

export type TranslationStatus = "fresh" | "stale" | "reviewed";
