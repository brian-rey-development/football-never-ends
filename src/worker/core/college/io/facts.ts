import { createQueue } from "@fne/kernel";
import { readRecord } from "./db.ts";
import * as pending from "./pending.ts";
import { decodeWeek, type WeekResult } from "@fne/college";

export type FactGame = {
	week: number;
	home: number;
	away: number;
	homePts: number;
	awayPts: number;
	conference: boolean;
	neutral: boolean;
	label?: string;
};

type Sums = Record<string, number>;

type PlayerFacts = { ctid: number; stats: Sums };

// What the stored weeks of a season add up to, for pages that show more than the season document holds. A season whose rosters are set and that has no week yet has empty facts.
export type SeasonFacts = {
	season: number;
	// The last week counted
	week: number;
	games: FactGame[];
	teams: Map<number, Sums>;
	players: Map<number, PlayerFacts>;
};

type Kept = { epoch: number; facts: SeasonFacts };

let kept: Kept | undefined;

const empty = (season: number): SeasonFacts => ({
	season,
	week: 0,
	games: [],
	teams: new Map(),
	players: new Map(),
});

const addStats = (sums: Sums, stats: Sums) => {
	for (const [key, value] of Object.entries(stats)) {
		sums[key] = (sums[key] ?? 0) + value;
	}
};

const sumsOf = <K>(map: Map<K, Sums>, key: K) => {
	const sums = map.get(key) ?? {};
	map.set(key, sums);
	return sums;
};

const addLines = (facts: SeasonFacts, result: WeekResult) => {
	for (const line of result.games.flatMap((game) => game.lines)) {
		addStats(sumsOf(facts.teams, line.ctid), line.stats);
		const player = facts.players.get(line.pid) ?? {
			ctid: line.ctid,
			stats: {},
		};
		facts.players.set(line.pid, player);
		addStats(player.stats, line.stats);
	}
};

const gamesOf = (result: WeekResult): FactGame[] =>
	result.scheduled.map((game, index) => ({
		week: result.week,
		home: game.home,
		away: game.away,
		homePts: result.games[index]!.score[0],
		awayPts: result.games[index]!.score[1],
		conference: game.conference,
		neutral: game.neutral ?? false,
		label: game.label,
	}));

const addWeek = (facts: SeasonFacts, result: WeekResult) => {
	facts.games.push(...gamesOf(result));
	addLines(facts, result);
	facts.week = result.week;
};

// The kept facts are extended in place, a week at a time, so the tenth week costs one record and not ten
const startOf = (season: number, revealed: number) => {
	const usable =
		kept?.epoch === pending.epoch() &&
		kept.facts.season === season &&
		kept.facts.week <= revealed;
	return usable ? kept!.facts : empty(season);
};

const load = async (season: number) => {
	const epoch = pending.epoch();
	const doc = await readRecord("collegeSeasons", season);
	if (!doc && !(await readRecord("collegeRosters", season))) {
		return undefined;
	}
	const revealed = doc?.revealedWeek ?? 0;
	const facts = startOf(season, revealed);
	for (let week = facts.week + 1; week <= revealed; week++) {
		const record = await readRecord("collegeWeeks", [season, week]);
		if (!record) {
			break;
		}
		addWeek(facts, decodeWeek(record));
	}
	kept = { epoch, facts };
	return facts;
};

const loads = createQueue();

/** @internal test reset of module state */
export const resetFacts = () => {
	kept = undefined;
};

// Loads run one after another. Two pages that load at once would both extend the kept facts from the same week and count the next one twice.
export const seasonFacts = (season: number) => loads(() => load(season));
