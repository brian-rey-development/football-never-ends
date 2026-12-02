import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { latestFullSeason } from "./nflReference.ts";
import {
	buildNflScorecard,
	nflFiles,
	serializeNflScorecard,
} from "./scorecardNfl.ts";

const OUTPUT_PATH = "tools/gm-harness/data/nfl-scorecard.json";
const DIR_ENV = "FNE_NFLVERSE_DIR";
const REFRESH_FLAG = "--refresh";
const cacheDir =
	process.env[DIR_ENV] ?? join(homedir(), ".cache", "fne-sim", "nflverse");
const refresh = process.argv.includes(REFRESH_FLAG);

const exists = async (path: string) => {
	try {
		await stat(path);
		return true;
	} catch {
		return false;
	}
};

// About 45 files and 40 MB, so a file already in the cache is reused unless --refresh is given
const cached = async (url: string) => {
	const path = join(cacheDir, basename(url));
	if (refresh || !(await exists(path))) {
		const response = await fetch(url);
		if (!response.ok) {
			throw new Error(`${url} returned ${response.status}`);
		}
		await writeFile(path, await response.text());
	}
	return path;
};

const read = async (url: string) => readFile(await cached(url), "utf8");

const readAll = async (urls: readonly string[]) => {
	const texts: string[] = [];
	for (const url of urls) {
		texts.push(await read(url));
	}
	return texts;
};

await mkdir(cacheDir, { recursive: true });
const gamesUrl = nflFiles(0).games;
const games = await read(gamesUrl);
const files = nflFiles(latestFullSeason(games));
const built = buildNflScorecard({
	games,
	players: await read(files.players),
	draftPicks: await read(files.draftPicks),
	snaps: await readAll(files.snaps),
	stats: await readAll(files.stats),
});
const retrieved = (await stat(await cached(gamesUrl))).mtime;
await writeFile(
	OUTPUT_PATH,
	serializeNflScorecard(built, retrieved.toISOString().slice(0, 10)),
);
console.log(`wrote ${OUTPUT_PATH}`);
for (const [key, { value, se, n, df }] of Object.entries(built.metrics)) {
	console.log(
		`${key.padEnd(24)} ${value.toFixed(3)} se ${se.toFixed(3)} n ${n} df ${df.toFixed(1)}`,
	);
}
