import { App, Modal, Setting } from "obsidian";

export interface TextInputModalOptions {
	title: string;
	value: string;
	placeholder: string;
	buttonText: string;
}

export class TextInputModal extends Modal {
	private resolver!: (value: string | null) => void;
	private value: string;

	constructor(app: App, private readonly options: TextInputModalOptions) {
		super(app);
		this.value = options.value;
	}

	openAndGetValue(): Promise<string | null> {
		return new Promise((resolve) => {
			this.resolver = resolve;
			this.open();
		});
	}

	onOpen() {
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass("vault-translator-modal");

		contentEl.createEl("h2", { text: this.options.title });

		new Setting(contentEl)
			.setName("Folder")
			.addText((text) =>
				text
					.setPlaceholder(this.options.placeholder)
					.setValue(this.value)
					.onChange((value) => {
						this.value = value;
					}),
			);

		new Setting(contentEl)
			.addButton((button) =>
				button.setButtonText(this.options.buttonText).setCta().onClick(() => {
					this.close();
					this.resolver(this.value);
				}),
			)
			.addButton((button) =>
				button.setButtonText("Cancel").onClick(() => {
					this.close();
					this.resolver(null);
				}),
			);
	}

	onClose() {
		this.contentEl.empty();
	}
}
