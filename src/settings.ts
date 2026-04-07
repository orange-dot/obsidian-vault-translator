import { App, PluginSettingTab, Setting } from "obsidian";

import VaultTranslatorPlugin from "./main";
import { VaultTranslatorSettings } from "./types";

export const DEFAULT_SETTINGS: VaultTranslatorSettings = {
	codexPath: "codex",
	codexSkillsRoot: "~/.codex/skills",
	codexSkillNamespace: "vault-translator",
	vaultConfigFolder: ".translator",
	defaultProfileId: "default-en",
	defaultGlossaryId: "default",
	defaultSkillId: "serbian-to-english-tech-translator",
	openTranslatedNoteAfterCreate: true,
	showNotices: true,
	executionTimeoutMs: 180000,
	maxConcurrentBatchJobs: 1,
};

export class VaultTranslatorSettingTab extends PluginSettingTab {
	plugin: VaultTranslatorPlugin;

	constructor(app: App, plugin: VaultTranslatorPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Codex path")
			.setDesc("Executable used for translation jobs.")
			.addText((text) =>
				text
					.setPlaceholder("codex")
					.setValue(this.plugin.settings.codexPath)
					.onChange(async (value) => {
						this.plugin.settings.codexPath = value.trim() || DEFAULT_SETTINGS.codexPath;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Codex skills root")
			.setDesc("Global Codex skills directory where synced translation skills are written.")
			.addText((text) =>
				text
					.setPlaceholder("~/.codex/skills")
					.setValue(this.plugin.settings.codexSkillsRoot)
					.onChange(async (value) => {
						this.plugin.settings.codexSkillsRoot = value.trim() || DEFAULT_SETTINGS.codexSkillsRoot;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Codex skill namespace")
			.setDesc("Subfolder under the Codex skills root used for this vault's managed translator skills.")
			.addText((text) =>
				text
					.setPlaceholder("vault-translator")
					.setValue(this.plugin.settings.codexSkillNamespace)
					.onChange(async (value) => {
						this.plugin.settings.codexSkillNamespace = value.trim() || DEFAULT_SETTINGS.codexSkillNamespace;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Vault config folder")
			.setDesc("Vault-relative folder containing profiles, glossaries, and source skills.")
			.addText((text) =>
				text
					.setPlaceholder(".translator")
					.setValue(this.plugin.settings.vaultConfigFolder)
					.onChange(async (value) => {
						this.plugin.settings.vaultConfigFolder = value.trim() || DEFAULT_SETTINGS.vaultConfigFolder;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Default profile id")
			.setDesc("JSON profile file id used by note translation commands.")
			.addText((text) =>
				text
					.setPlaceholder("default-en")
					.setValue(this.plugin.settings.defaultProfileId)
					.onChange(async (value) => {
						this.plugin.settings.defaultProfileId = value.trim() || DEFAULT_SETTINGS.defaultProfileId;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Default glossary id")
			.setDesc("Glossary JSON file id used when the active profile does not override glossaryIds.")
			.addText((text) =>
				text
					.setPlaceholder("default")
					.setValue(this.plugin.settings.defaultGlossaryId)
					.onChange(async (value) => {
						this.plugin.settings.defaultGlossaryId = value.trim() || DEFAULT_SETTINGS.defaultGlossaryId;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Default skill id")
			.setDesc("Vault skill file id to sync and inject into Codex prompts.")
			.addText((text) =>
				text
					.setPlaceholder("serbian-to-english-tech-translator")
					.setValue(this.plugin.settings.defaultSkillId)
					.onChange(async (value) => {
						this.plugin.settings.defaultSkillId = value.trim() || DEFAULT_SETTINGS.defaultSkillId;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Execution timeout (ms)")
			.setDesc("How long the plugin waits for a single Codex translation run.")
			.addText((text) =>
				text
					.setPlaceholder("180000")
					.setValue(String(this.plugin.settings.executionTimeoutMs))
					.onChange(async (value) => {
						const parsed = Number.parseInt(value, 10);
						this.plugin.settings.executionTimeoutMs = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_SETTINGS.executionTimeoutMs;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Max concurrent batch jobs")
			.setDesc("How many folder translation jobs can run in parallel.")
			.addText((text) =>
				text
					.setPlaceholder("1")
					.setValue(String(this.plugin.settings.maxConcurrentBatchJobs))
					.onChange(async (value) => {
						const parsed = Number.parseInt(value, 10);
						this.plugin.settings.maxConcurrentBatchJobs = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_SETTINGS.maxConcurrentBatchJobs;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Open translated note after create")
			.setDesc("Open the sibling translation after a successful note translation or refresh.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.openTranslatedNoteAfterCreate)
					.onChange(async (value) => {
						this.plugin.settings.openTranslatedNoteAfterCreate = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Show notices")
			.setDesc("Display notices for successful operations and warnings.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.showNotices)
					.onChange(async (value) => {
						this.plugin.settings.showNotices = value;
						await this.plugin.saveSettings();
					}),
			);

		new Setting(containerEl)
			.setName("Sync skills now")
			.setDesc("Write vault-defined translation skills into ~/.codex/skills immediately.")
			.addButton((button) =>
				button.setButtonText("Sync").onClick(async () => {
					await this.plugin.syncTranslationSkills(true);
				}),
			);
	}
}
