import { createWriteStream } from "node:fs";
import { mkdir, rename, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";
import { readRecords } from "../calibration-football/csv.ts";
import {
	columnIndex,
	readerFor,
	type RowReader,
} from "../calibration-football/rowReader.ts";

export {
	COLLEGE_SEASONS,
	DRAFT_SEASONS,
	OUTCOME_SEASONS,
	PRIOR_DECADE,
} from "./windows.ts";
export const CACHE_DIR = new URL("./.cache/", import.meta.url);

const NFL_TABLES = ["draft_picks", "combine", "players"] as const;
type NflTable = (typeof NFL_TABLES)[number];
export type SourceName = NflTable | `college_pbp_${number}`;

const NFL_BASE = "https://github.com/nflverse/nflverse-data/releases/download";
const COLLEGE_BASE =
	"https://github.com/sportsdataverse/sportsdataverse-data/releases/download/cfbfastR_cfb_pbp";
const COLLEGE_PREFIX = "college_pbp_";
const DOWNLOAD_TIMEOUT_MS = 15 * 60 * 1000;

const isNflTable = (name: SourceName): name is NflTable =>
	(NFL_TABLES as readonly string[]).includes(name);

export const sourceUrl = (name: SourceName) =>
	isNflTable(name)
		? `${NFL_BASE}/${name}/${name}.csv`
		: `${COLLEGE_BASE}/play_by_play_${name.slice(COLLEGE_PREFIX.length)}.csv`;

export const cachePath = (name: SourceName, cacheDir: URL = CACHE_DIR) =>
	new URL(`${name}.csv.gz`, cacheDir);

const isFile = async (url: URL) => {
	try {
		return (await stat(url)).isFile();
	} catch {
		return false;
	}
};

const download = async (url: string, target: URL, fetcher: typeof fetch) => {
	console.log(`Downloading ${url}`);
	const res = await fetcher(url, {
		signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
	});
	if (!res.ok || !res.body) {
		throw new Error(`Download failed for ${url}: HTTP ${res.status}`);
	}
	const partial = new URL(`${target.href}.partial`);
	await pipeline(
		Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]),
		createGzip(),
		createWriteStream(partial),
	);
	await rename(partial, target);
};

export const ensureCached = async (
	name: SourceName,
	fetcher: typeof fetch = fetch,
	cacheDir: URL = CACHE_DIR,
) => {
	await mkdir(cacheDir, { recursive: true });
	const target = cachePath(name, cacheDir);
	if (!(await isFile(target))) {
		await download(sourceUrl(name), target, fetcher);
	}
	return target;
};

export async function* readRows<C extends string>(
	name: SourceName,
	columns: readonly C[],
	cacheDir: URL = CACHE_DIR,
): AsyncGenerator<RowReader<C>> {
	let index: ReturnType<typeof columnIndex<C>> | undefined;
	for await (const record of readRecords(cachePath(name, cacheDir))) {
		if (!index) {
			index = columnIndex(record, columns);
			continue;
		}
		yield readerFor(record, index);
	}
}
