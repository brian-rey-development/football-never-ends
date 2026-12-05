import { createHash } from "node:crypto";
import {
	access,
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const CACHE_ROOT = path.join(REPO_ROOT, "node_modules/.cache/fne-calibration");
const SOURCE_FILE = /\.(?:ts|tsx|json)$/;
const KEY_LENGTH = 16;

// Everything that can change a generated player: the league generator and what it draws from. The sim engine sits under packages/football/src too, so an engine edit regenerates the rosters, which costs about a second, and a missed dependency would cost a wrong bench
export const GENERATOR_SOURCES = [
	"src/worker",
	"src/common",
	"src/test/engine/calibrationLeague.ts",
	"src/test/helpers.ts",
	"packages",
	"data",
] as const;

const SKIPPED_DIRECTORIES = new Set(["node_modules", ".cache", "build"]);

const listFiles = async (target: string): Promise<string[]> => {
	const entries = await readdir(target, { withFileTypes: true }).catch(
		(error: NodeJS.ErrnoException) => {
			if (error.code === "ENOTDIR") {
				return null;
			}
			throw error;
		},
	);
	if (entries === null) {
		return [target];
	}
	const nested = await Promise.all(
		entries
			.filter((e) => !SKIPPED_DIRECTORIES.has(e.name))
			.map((e) => listFiles(path.join(target, e.name))),
	);
	return nested.flat().filter((file) => SOURCE_FILE.test(file));
};

export const hashSources = async (
	roots: readonly string[] = GENERATOR_SOURCES,
	base: string = REPO_ROOT,
) => {
	const files = (
		await Promise.all(roots.map((root) => listFiles(path.join(base, root))))
	)
		.flat()
		.sort();
	const hash = createHash("sha256");
	for (const file of files) {
		hash.update(`${path.relative(base, file)}\0`);
		hash.update(await readFile(file));
	}
	return hash.digest("hex");
};

export const cacheKey = (sourcesHash: string, seed: number) =>
	createHash("sha256")
		.update(`${sourcesHash}:${seed}`)
		.digest("hex")
		.slice(0, KEY_LENGTH);

export const rosterFile = (key: string, rosterSet: number, root = CACHE_ROOT) =>
	path.join(root, key, `rosters-${rosterSet}.json`);

export const prepareCache = async (key: string, root = CACHE_ROOT) => {
	await mkdir(path.join(root, key), { recursive: true });
	const others = (await readdir(root)).filter((name) => name !== key);
	await Promise.all(
		others.map((name) =>
			rm(path.join(root, name), { recursive: true, force: true }),
		),
	);
};

export const fileExists = (file: string) =>
	access(file).then(
		() => true,
		() => false,
	);

export const writeAtomically = async (file: string, text: string) => {
	const partial = `${file}.${process.pid}.tmp`;
	await writeFile(partial, text);
	await rename(partial, file);
};
