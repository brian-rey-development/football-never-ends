import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

// Deletes what TypeScript reports as unused (imports, locals, private functions) in the given files, using the compiler's own quick fix, and repeats because one deletion can leave another declaration unused. Usage: node tools/refactor/removeUnused.ts <tsconfig> <file>...

const UNUSED_CODES = new Set([6133, 6192, 6196, 6198, 6199, 6205]);
const FIX_NAME = "unusedIdentifier";
const KEEPING_FIX_PREFIX = "Prefix";
const MAX_ROUNDS = 20;
const MAX_FIXES_PER_FILE = 500;
const EFFECT_PATTERN = /\bawait\b|\w\(/;

type Files = Map<string, { text: string; version: number }>;

const readConfig = (configPath: string) => {
	const parsed = ts.getParsedCommandLineOfConfigFile(
		configPath,
		{},
		{
			...ts.sys,
			onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
				throw new Error(
					ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
				);
			},
		},
	);
	if (!parsed) {
		throw new Error(`Could not read ${configPath}`);
	}
	return parsed;
};

const makeService = (parsed: ts.ParsedCommandLine, files: Files) => {
	const host: ts.LanguageServiceHost = {
		getScriptFileNames: () => parsed.fileNames,
		getScriptVersion: (fileName) => String(files.get(fileName)?.version ?? 0),
		getScriptSnapshot: (fileName) => {
			const text = files.get(fileName)?.text ?? ts.sys.readFile(fileName);
			return text === undefined
				? undefined
				: ts.ScriptSnapshot.fromString(text);
		},
		getCurrentDirectory: () => process.cwd(),
		getCompilationSettings: () => parsed.options,
		getDefaultLibFileName: ts.getDefaultLibFilePath,
		fileExists: ts.sys.fileExists,
		readFile: ts.sys.readFile,
		readDirectory: ts.sys.readDirectory,
		directoryExists: ts.sys.directoryExists,
		getDirectories: ts.sys.getDirectories,
	};
	return ts.createLanguageService(host, ts.createDocumentRegistry());
};

const applyChanges = (text: string, changes: readonly ts.TextChange[]) =>
	changes
		.toSorted((a, b) => b.span.start - a.span.start)
		.reduce(
			(result, change) =>
				result.slice(0, change.span.start) +
				change.newText +
				result.slice(change.span.start + change.span.length),
			text,
		);

const reportEffects = (
	fileName: string,
	text: string,
	changes: readonly ts.TextChange[],
) => {
	for (const change of changes) {
		const removed = text.slice(
			change.span.start,
			change.span.start + change.span.length,
		);
		if (
			EFFECT_PATTERN.test(removed) &&
			!removed.trimStart().startsWith("import")
		) {
			console.log(
				`check ${path.relative(process.cwd(), fileName)}: ${removed.trim().slice(0, 120)}`,
			);
		}
	}
};

const unusedDiagnostics = (service: ts.LanguageService, fileName: string) =>
	service
		.getSemanticDiagnostics(fileName)
		.filter((diagnostic) => UNUSED_CODES.has(diagnostic.code));

// One diagnostic at a time, because the combined fix also deletes unused parameters, which TypeScript only suggests here.
const deletionFor = (
	service: ts.LanguageService,
	fileName: string,
	diagnostic: ts.Diagnostic,
) => {
	const start = diagnostic.start ?? 0;
	const fixes = service.getCodeFixesAtPosition(
		fileName,
		start,
		start + (diagnostic.length ?? 0),
		[diagnostic.code],
		{},
		{},
	);
	const fix = fixes.find(
		(candidate) =>
			candidate.fixName === FIX_NAME &&
			!candidate.description.startsWith(KEEPING_FIX_PREFIX),
	);
	return (
		fix?.changes.flatMap((change) =>
			change.fileName === fileName ? change.textChanges : [],
		) ?? []
	);
};

const firstDeletion = (service: ts.LanguageService, fileName: string) => {
	for (const diagnostic of unusedDiagnostics(service, fileName)) {
		const changes = deletionFor(service, fileName, diagnostic);
		if (changes.length > 0) {
			return changes;
		}
	}
	return [];
};

const fixOne = (
	service: ts.LanguageService,
	fileName: string,
	files: Files,
) => {
	const changes = firstDeletion(service, fileName);
	const current = files.get(fileName) ?? {
		text: readFileSync(fileName, "utf8"),
		version: 0,
	};
	const text = applyChanges(current.text, changes);
	if (text === current.text) {
		return false;
	}
	reportEffects(fileName, current.text, changes);
	files.set(fileName, { text, version: current.version + 1 });
	writeFileSync(fileName, text);
	return true;
};

const fixFile = (
	service: ts.LanguageService,
	fileName: string,
	files: Files,
) => {
	let changed = false;
	for (
		let fix = 0;
		fix < MAX_FIXES_PER_FILE && fixOne(service, fileName, files);
		fix += 1
	) {
		changed = true;
	}
	return changed;
};

const main = ([configPath, ...targets]: string[]) => {
	if (!configPath) {
		throw new Error("Usage: removeUnused.ts <tsconfig> <file>...");
	}
	const parsed = readConfig(configPath);
	const files: Files = new Map();
	const service = makeService(parsed, files);
	const known = new Set(parsed.fileNames);
	const fileNames = targets
		.map((target) => path.resolve(target))
		.filter((fileName) => known.has(fileName));
	for (let round = 0; round < MAX_ROUNDS; round += 1) {
		const changed = fileNames.filter((fileName) =>
			fixFile(service, fileName, files),
		);
		console.log(`round ${round + 1}: ${changed.length} files changed`);
		if (changed.length === 0) {
			return;
		}
	}
};

main(process.argv.slice(2));
