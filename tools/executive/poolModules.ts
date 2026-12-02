import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import {
	importBatch,
	poolModulePath,
	poolContractIssues,
	poolOf,
	renderPoolModule,
	rowKey,
} from "./frameBatch.ts";

const ROOT = join(import.meta.dirname, "../..");
export const BATCHES_DIR = join(import.meta.dirname, "batches");
const FRAMES_DIR = join(ROOT, "src/worker/core/executive/text/quotes/frames");
const OXFMT = join(ROOT, "node_modules/.bin/oxfmt");
const OVERRIDES_SUFFIX = ".overrides.json";

const readJson = (path: string): unknown =>
	JSON.parse(readFileSync(path, "utf8"));

const overridesFor = (batchPath: string) => {
	const path = batchPath.replace(/\.json$/, OVERRIDES_SUFFIX);
	return existsSync(path) ? readJson(path) : {};
};

export const batchFiles = (dir = BATCHES_DIR) =>
	readdirSync(dir)
		.filter(
			(name) => name.endsWith(".json") && !name.endsWith(OVERRIDES_SUFFIX),
		)
		.sort()
		.map((name) => join(dir, name));

const format = (text: string, target: string) =>
	execFileSync(OXFMT, [`--stdin-filepath=${target}`], {
		input: text,
		encoding: "utf8",
	});

// The module text is formatted the way the commit hook formats it, so a
// fresh import matches the committed file byte for byte.
export const buildPoolModule = (batchPath: string) => {
	const pool = poolOf(basename(batchPath));
	const frames = importBatch(
		readJson(batchPath),
		overridesFor(batchPath),
		pool,
	);
	const target = join(FRAMES_DIR, poolModulePath(pool));
	const source = `tools/executive/batches/${basename(batchPath)}`;
	return {
		target,
		count: frames.length,
		text: format(renderPoolModule(frames, source), target),
		contract: poolContractIssues(frames, pool),
	};
};

// One line per batch row, hash first. The hash is the key an overrides entry
// uses, so this is the list to copy from.
export const rowListing = (batchPath: string) => {
	const rows = readJson(batchPath);
	if (!Array.isArray(rows)) {
		throw new Error(`${batchPath} must be a JSON array`);
	}
	return rows.map(
		(row: { text?: unknown }) => `${rowKey(row)}  ${String(row.text)}`,
	);
};
