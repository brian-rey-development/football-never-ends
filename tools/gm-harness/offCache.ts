import { createHash } from "node:crypto";
import {
	copyFile,
	mkdir,
	readFile,
	readdir,
	rename,
	rm,
	stat,
} from "node:fs/promises";
import { homedir } from "node:os";
import { join, posix, relative, sep } from "node:path";

// Mode off is proven identical to the base engine by pnpm gm-harness:neutrality, so the executive code cannot change an off league and a calibration round does not need to play one again. Everything else the league reads can, so it is part of the key.
const EXECUTIVE_DIR = "src/worker/core/executive/";
const KEYED_TREES = ["src", "data", "tools/lib", "common"];
const KEYED_FILES = [
	"package.json",
	"pnpm-lock.yaml",
	"vitest.config.ts",
	"tsconfig.base.json",
	"tools/gm-harness/writeResult.ts",
];
// The entry point of a league decides what is played and what is written, unlike the other tests
const KEYED_TESTS = new Set(["leagueRun.test.ts"]);
const TEST_SUFFIX = ".test.ts";
const SKIPPED_DIRS = new Set(["node_modules", ".git"]);
const KEY_LENGTH = 16;
const KEEP_PER_SLOT = 4;

export const defaultCacheDir = () =>
	process.env.GM_HARNESS_CACHE ??
	join(homedir(), ".cache", "fne-gm-harness", "off");

// relativePath uses forward slashes, from the repository root. The executive code is left out of the key of a feature off league and kept in the key of every other league.
export const isKeyedPath = (relativePath: string, withExecutive = false) => {
	if (!withExecutive && relativePath.startsWith(EXECUTIVE_DIR)) {
		return false;
	}
	const name = posix.basename(relativePath);
	return !name.endsWith(TEST_SUFFIX) || KEYED_TESTS.has(name);
};

const walk = async (
	root: string,
	tree: string,
	withExecutive: boolean,
): Promise<string[]> => {
	const entries = await readdir(join(root, tree), {
		recursive: true,
		withFileTypes: true,
	}).catch(() => []);
	return entries
		.filter((entry) => entry.isFile())
		.map((entry) =>
			relative(root, join(entry.parentPath, entry.name)).split(sep).join("/"),
		)
		.filter(
			(path) =>
				!path.split("/").some((part) => SKIPPED_DIRS.has(part)) &&
				isKeyedPath(path, withExecutive),
		);
};

export const listKeyedFiles = async (root: string, withExecutive = false) => {
	const trees = await Promise.all(
		KEYED_TREES.map((tree) => walk(root, tree, withExecutive)),
	);
	return [...trees.flat(), ...KEYED_FILES].sort();
};

const hashFile = async (root: string, path: string) => {
	const content = await readFile(join(root, path)).catch(() => undefined);
	return `${path}\0${content ? createHash("sha256").update(content).digest("hex") : "missing"}`;
};

// A hash of every file the league can read, without the executive code unless asked for. Concurrent reads, because the data folder is large.
export const hashSources = async (root: string, withExecutive = false) => {
	const files = await listKeyedFiles(root, withExecutive);
	const lines = await Promise.all(files.map((path) => hashFile(root, path)));
	return createHash("sha256").update(lines.join("\n")).digest("hex");
};

// mode is "off" when left out, which keeps the keys of the leagues cached before other modes were
// scorecard says the result also holds the scorecard rows. It is part of the key only when set, so a league played without them is never handed to a scorecard round and the keys of every other round stay as they were.
export type OffSlot = {
	seed: number;
	seasons: number;
	mode?: string;
	scorecard?: boolean;
	// Part of the key only when set, like scorecard, because the result then also holds who left
	turnover?: boolean;
};

const modeOf = (slot: OffSlot) => slot.mode ?? "off";

export const offCacheKey = (sourceHash: string, slot: OffSlot) =>
	createHash("sha256")
		.update(
			JSON.stringify({
				sourceHash,
				seed: slot.seed,
				seasons: slot.seasons,
				mode: modeOf(slot),
				node: process.versions.node.split(".")[0],
				...(slot.scorecard ? { scorecard: true } : {}),
				...(slot.turnover ? { turnover: true } : {}),
			}),
		)
		.digest("hex")
		.slice(0, KEY_LENGTH);

const slotPrefix = (slot: OffSlot) =>
	`${modeOf(slot)}-s${slot.seed}-n${slot.seasons}-`;

export const cacheFilePath = (dir: string, slot: OffSlot, key: string) =>
	join(dir, `${slotPrefix(slot)}${key}.json`);

const isUsable = async (path: string, slot: OffSlot) => {
	try {
		const run = JSON.parse(await readFile(path, "utf8")) as {
			seed?: number;
			mode?: string;
		};
		return run.mode === modeOf(slot) && run.seed === slot.seed;
	} catch {
		return false;
	}
};

// Copies the cached run to where the gates read it, and says whether there was one
export const restoreOffRun = async (
	dir: string,
	slot: OffSlot,
	key: string,
	target: string,
) => {
	const path = cacheFilePath(dir, slot, key);
	if (!(await isUsable(path, slot))) {
		return false;
	}
	await mkdir(join(target, ".."), { recursive: true });
	await copyFile(path, target);
	return true;
};

const staleEntries = async (dir: string, slot: OffSlot) => {
	const prefix = slotPrefix(slot);
	const names = (await readdir(dir)).filter((name) => name.startsWith(prefix));
	const dated = await Promise.all(
		names.map(async (name) => ({
			name,
			time: (await stat(join(dir, name))).mtimeMs,
		})),
	);
	return dated
		.sort((a, b) => b.time - a.time)
		.slice(KEEP_PER_SLOT)
		.map((entry) => entry.name);
};

// Written beside the final name and renamed, so a job reading the cache never sees half a file. Only the newest few versions of a slot are kept.
export const storeOffRun = async (
	dir: string,
	slot: OffSlot,
	key: string,
	source: string,
) => {
	await mkdir(dir, { recursive: true });
	const path = cacheFilePath(dir, slot, key);
	const partial = `${path}.${process.pid}.partial`;
	await copyFile(source, partial);
	await rename(partial, path);
	for (const name of await staleEntries(dir, slot)) {
		await rm(join(dir, name), { force: true });
	}
};
