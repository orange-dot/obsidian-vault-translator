import { App, Notice, Plugin, TFile } from "obsidian";

import { DEFAULT_SETTINGS, VaultTranslatorSettingTab } from "./settings";
import { VaultTranslatorService } from "./translator";
import { VaultTranslatorSettings } from "./types";

export default class VaultTranslatorPlugin extends Plugin {
	settings!: VaultTranslatorSettings;
	private translator!: VaultTranslatorService;

	async onload() {
		await this.loadSettings();
		this.translator = new VaultTranslatorService({
			app: this.app,
			getSettings: () => this.settings,
			notice: (message) => this.notice(message),
		});

		this.addCommand({
			id: "translate-current-note",
			name: "Translate current note",
			checkCallback: (checking) => this.requireMarkdownFile(checking, async (file) => {
				await this.translator.translateCurrentNote(file);
			}),
		});

		this.addCommand({
			id: "translate-selection",
			name: "Translate selection",
			editorCallback: async (editor) => {
				await this.translator.translateSelection(editor.getSelection(), editor.getCursor("to"), editor);
			},
		});

		this.addCommand({
			id: "refresh-translation",
			name: "Refresh translation",
			checkCallback: (checking) => this.requireMarkdownFile(checking, async (file) => {
				await this.translator.refreshTranslation(file);
			}),
		});

		this.addCommand({
			id: "open-paired-translation",
			name: "Open paired translation",
			checkCallback: (checking) => this.requireMarkdownFile(checking, async (file) => {
				await this.translator.openPairedTranslation(file);
			}),
		});

		this.addCommand({
			id: "batch-translate-folder",
			name: "Batch translate folder",
			checkCallback: (checking) => this.requireMarkdownFile(checking, async (file) => {
				await this.translator.batchTranslateFolder(file.parent?.path ?? "");
			}),
		});

		this.addCommand({
			id: "mark-translation-reviewed",
			name: "Mark translation as reviewed",
			checkCallback: (checking) => this.requireMarkdownFile(checking, async (file) => {
				await this.translator.markTranslationReviewed(file);
			}),
		});

		this.addCommand({
			id: "sync-translation-skills",
			name: "Sync translation skills to Codex",
			callback: async () => {
				await this.translator.syncTranslationSkills(true);
			},
		});

		this.addCommand({
			id: "open-translator-settings",
			name: "Open translator settings",
			callback: () => {
				const settingsManager = (this.app as App & {
					setting?: {
						open: () => void;
						openTabById: (id: string) => void;
					};
				}).setting;
				settingsManager?.open();
				settingsManager?.openTabById(this.manifest.id);
			},
		});

		this.addSettingTab(new VaultTranslatorSettingTab(this.app, this));

		this.registerEvent(this.app.workspace.on("file-open", (file) => {
			if (file) {
				void this.translator.updateOpenedTranslationStatus(file);
			}
		}));

		void this.translator.validateEnvironment(false);
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData() as Partial<VaultTranslatorSettings>);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	public async syncTranslationSkills(showNotice: boolean) {
		return await this.translator.syncTranslationSkills(showNotice);
	}

	private requireMarkdownFile(checking: boolean, callback: (file: TFile) => Promise<void>): boolean {
		const file = this.app.workspace.getActiveFile();
		if (!file || file.extension !== "md") {
			return false;
		}
		if (!checking) {
			void callback(file);
		}
		return true;
	}

	private notice(message: string) {
		if (this.settings.showNotices) {
			new Notice(message, 6000);
		}
	}
}
