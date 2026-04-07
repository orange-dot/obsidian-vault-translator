import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { spawn } from "node:child_process";

import { CodexTranslationResult } from "./types";

interface RunCodexOptions {
	codexPath: string;
	cwd: string;
	prompt: string;
	timeoutMs: number;
	model?: string;
	profile?: string;
}

const OUTPUT_SCHEMA = {
	type: "object",
	additionalProperties: false,
	required: [
		"translated_markdown",
		"detected_source_language",
		"target_language",
		"preserved_terms",
		"warnings",
	],
	properties: {
		translated_markdown: { type: "string" },
		detected_source_language: { type: "string" },
		target_language: { type: "string" },
		preserved_terms: {
			type: "array",
			items: { type: "string" },
		},
		warnings: {
			type: "array",
			items: { type: "string" },
		},
	},
};

export async function runCodexTranslation(options: RunCodexOptions): Promise<CodexTranslationResult> {
	const tempRoot = await mkdtemp(path.join(tmpdir(), "vault-translator-"));
	const schemaPath = path.join(tempRoot, "schema.json");
	const outputPath = path.join(tempRoot, "output.json");

	try {
		await writeFile(schemaPath, JSON.stringify(OUTPUT_SCHEMA, null, 2), "utf8");

		const args = ["exec", "--skip-git-repo-check", "--ephemeral", "-C", options.cwd, "--output-schema", schemaPath, "-o", outputPath];
		if (options.profile) {
			args.push("-p", options.profile);
		}
		if (options.model) {
			args.push("-m", options.model);
		}
		args.push("-");

		const stderr = await runSpawn(options.codexPath, args, options.prompt, options.cwd, options.timeoutMs);
		const rawOutput = await readFile(outputPath, "utf8");
		const parsed = validateCodexOutput(rawOutput);
		if (parsed.target_language.length === 0) {
			parsed.target_language = "unknown";
		}
		return parsed;
	} catch (error) {
		throw error instanceof Error ? error : new Error(String(error));
	} finally {
		await rm(tempRoot, { recursive: true, force: true });
	}
}

async function runSpawn(
	command: string,
	args: string[],
	stdinText: string,
	cwd: string,
	timeoutMs: number,
): Promise<string> {
	return new Promise((resolve, reject) => {
		const child = spawn(command, args, {
			cwd,
			stdio: ["pipe", "pipe", "pipe"],
		});

		let stderr = "";
		let timedOut = false;

		const timeout = setTimeout(() => {
			timedOut = true;
			child.kill("SIGTERM");
		}, timeoutMs);

		child.stderr.on("data", (chunk: Buffer | string) => {
			stderr += chunk.toString();
		});

		child.on("error", (error) => {
			clearTimeout(timeout);
			reject(error);
		});

		child.on("close", (code) => {
			clearTimeout(timeout);
			if (timedOut) {
				reject(new Error(`Codex translation timed out after ${timeoutMs}ms`));
				return;
			}
			if (code !== 0) {
				reject(new Error(stderr.trim() || `Codex exited with status ${code}`));
				return;
			}
			resolve(stderr);
		});

		child.stdin.write(stdinText);
		child.stdin.end();
	});
}

function validateCodexOutput(raw: string): CodexTranslationResult {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch (error) {
		throw new Error(`Codex returned invalid JSON: ${String(error)}`);
	}

	if (!parsed || typeof parsed !== "object") {
		throw new Error("Codex returned a non-object response");
	}

	const candidate = parsed as Record<string, unknown>;
	const translatedMarkdown = candidate.translated_markdown;
	const detectedSourceLanguage = candidate.detected_source_language;
	const targetLanguage = candidate.target_language;
	const preservedTerms = candidate.preserved_terms;
	const warnings = candidate.warnings;

	if (typeof translatedMarkdown !== "string") {
		throw new Error("Codex response is missing translated_markdown");
	}
	if (typeof detectedSourceLanguage !== "string") {
		throw new Error("Codex response is missing detected_source_language");
	}
	if (typeof targetLanguage !== "string") {
		throw new Error("Codex response is missing target_language");
	}
	if (!Array.isArray(preservedTerms) || preservedTerms.some((item) => typeof item !== "string")) {
		throw new Error("Codex response has invalid preserved_terms");
	}
	if (!Array.isArray(warnings) || warnings.some((item) => typeof item !== "string")) {
		throw new Error("Codex response has invalid warnings");
	}

	return {
		translated_markdown: translatedMarkdown,
		detected_source_language: detectedSourceLanguage,
		target_language: targetLanguage,
		preserved_terms: preservedTerms,
		warnings,
	};
}
