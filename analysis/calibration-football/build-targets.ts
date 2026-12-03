// Downloads nflverse play-by-play into .cache/ and writes targets.json.
// Cached files are never refreshed on their own: delete .cache/ to download again.
import { createWriteStream } from "node:fs";
import { mkdir, rename, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { TEAMS_PER_GAME } from "./constants.ts";
import { CACHE_DIR, SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import { seasonChecksums, writeGenerated } from "./generated.ts";
import { LOG_COLUMNS, logCollector, type SnapLogData } from "./snapLog.ts";
import {
	REGULAR_SEASON,
	type NflReader,
	isNullifiedScrimmageSnap,
	toFourthDown,
	toPlay,
	toTwoPointTry,
} from "./nflRows.ts";
import { assertPlausible, type SeasonCounts } from "./nflChecks.ts";
import { compute } from "./metrics.ts";
import type {
	FourthDown,
	GameResult,
	Play,
	Targets,
	TwoPointTry,
} from "./types.ts";

const BASE_URL =
	"https://github.com/nflverse/nflverse-data/releases/download/pbp";
const OUTPUT = new URL("./targets.json", import.meta.url);
const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000;

type GameScore = {
	home: number;
	away: number;
	homeTeam: string;
	awayTeam: string;
};

type SeasonData = {
	log: SnapLogData;
	plays: Play[];
	fourthDowns: FourthDown[];
	twoPoints: TwoPointTry[];
	games: Map<string, GameScore>;
	counts: SeasonCounts;
};

const isFile = async (url: URL) => {
	try {
		return (await stat(url)).isFile();
	} catch {
		return false;
	}
};

const download = async (season: number, target: URL) => {
	const url = `${BASE_URL}/play_by_play_${season}.csv.gz`;
	console.log(`Downloading ${url}`);
	const res = await fetch(url, {
		signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
	});
	if (!res.ok || !res.body) {
		throw new Error(`Download failed for ${url}: HTTP ${res.status}`);
	}
	const partial = new URL(`${target.href}.partial`);
	await pipeline(
		Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]),
		createWriteStream(partial),
	);
	await rename(partial, target);
};

const ensureDownloaded = async (season: number) => {
	await mkdir(CACHE_DIR, { recursive: true });
	const target = seasonPath(season);
	if (!(await isFile(target))) {
		await download(season, target);
	}
	return target;
};

const trackScore = (
	games: Map<string, GameScore>,
	r: NflReader,
	season: number,
) => {
	const home = r.number("total_home_score");
	const away = r.number("total_away_score");
	if (home === undefined || away === undefined) {
		return;
	}
	const id = r.text("game_id");
	const prior = games.get(id) ?? {
		home: 0,
		away: 0,
		homeTeam: `${season}|${r.text("home_team")}`,
		awayTeam: `${season}|${r.text("away_team")}`,
	};
	games.set(id, {
		...prior,
		home: Math.max(prior.home, home),
		away: Math.max(prior.away, away),
	});
};

const countFlags = (counts: SeasonCounts, r: NflReader) => {
	for (const column of ["sack", "qb_scramble", "qb_kneel"] as const) {
		if (r.flag(column)) {
			counts[column] += 1;
		}
	}
};

const addRow = (data: SeasonData, r: NflReader, season: number) => {
	if (r.text("season_type") !== REGULAR_SEASON) {
		return;
	}
	trackScore(data.games, r, season);
	countFlags(data.counts, r);
	const { play, missingYards } = toPlay(r, season);
	if (play) {
		data.plays.push(play);
	}
	data.counts.missingYards += missingYards ? 1 : 0;
	data.counts.nullifiedSnaps += isNullifiedScrimmageSnap(r) ? 1 : 0;
	const fourth = toFourthDown(r);
	if (fourth) {
		data.fourthDowns.push(fourth);
	}
	const twoPoint = toTwoPointTry(r, season);
	if (twoPoint) {
		data.twoPoints.push(twoPoint);
	}
};

const readSeason = async (season: number, path: URL): Promise<SeasonData> => {
	const data: SeasonData = {
		log: { snaps: [], gameIds: [] },
		plays: [],
		fourthDowns: [],
		twoPoints: [],
		games: new Map(),
		counts: {
			sack: 0,
			qb_scramble: 0,
			qb_kneel: 0,
			missingYards: 0,
			nullifiedSnaps: 0,
		},
	};
	const log = logCollector(season, data.log);
	for await (const row of readNflRows(path, LOG_COLUMNS)) {
		addRow(data, row, season);
		log.add(row);
	}
	log.finish();
	return data;
};

const loadSeason = async (season: number) => {
	const data = await readSeason(season, await ensureDownloaded(season));
	assertPlausible(season, data.games.size, data.plays, data.counts);
	console.log(
		`${season}: ${data.games.size} games, ${data.plays.length} scrimmage plays, ${data.counts.missingYards} dropped for missing yards or yard line, ${data.counts.nullifiedSnaps} nullified by penalty`,
	);
	return data;
};

const buildTargets = async (): Promise<Targets> => {
	const seasons = await Promise.all(SEASONS.map(loadSeason));
	const plays = seasons.flatMap((s) => s.plays);
	const fourthDowns = seasons.flatMap((s) => s.fourthDowns);
	const twoPoints = seasons.flatMap((s) => s.twoPoints);
	const scores = seasons.flatMap((s) => [...s.games.values()]);
	const snapLog = seasons.flatMap((s) => s.log.snaps);
	const gameIds = seasons.flatMap((s) => s.log.gameIds);
	const games = scores.map((score): GameResult => ({
		scores: [score.home, score.away],
		teams: [score.homeTeam, score.awayTeam],
	}));
	const nullifiedSnaps = seasons.reduce(
		(total, s) => total + s.counts.nullifiedSnaps,
		0,
	);
	return {
		seasons: SEASONS,
		source: `${BASE_URL}/play_by_play_<season>.csv.gz (regular season only)`,
		sample: {
			games: scores.length,
			teamGames: scores.length * TEAMS_PER_GAME,
			scrimmagePlays: plays.length,
			fourthDowns: fourthDowns.length,
		},
		...compute({
			plays,
			fourthDowns,
			games,
			nullifiedSnaps,
			twoPoints,
			snapLog,
			gameIds,
		}),
	};
};

await writeGenerated(
	OUTPUT,
	`${JSON.stringify({ ...(await buildTargets()), sha256: await seasonChecksums() }, null, "\t")}\n`,
);
console.log(`Wrote ${fileURLToPath(OUTPUT)}`);
