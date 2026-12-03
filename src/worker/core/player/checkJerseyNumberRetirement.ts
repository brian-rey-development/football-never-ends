import type { Player } from "../../../common/types/player.ts";
import type { Team } from "../../../common/types/team.ts";
import { maxBy, orderBy } from "../../../common/utils.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import logEvent from "../../util/logEvent.ts";
import helpers from "../../util/helpers.ts";
import { getThreshold } from "./madeHof.ts";
import { userControlsTeam } from "../../util/userControlsTeam.ts";

// Higher in basketball, because real player leagues have a lot
const MAX_RETIRED_JERSEY_NUMBERS_PER_AI_TEAM = 12;

type ValueStat =
	| "war"
	| "dws"
	| "ows"
	| "ewa"
	| "av"
	| "evG"
	| "ppG"
	| "shG"
	| "evA"
	| "ppA"
	| "shA"
	| "ops"
	| "dps"
	| "gps";

// Just the stats used here, so this works with a row from p.stats or a processed stats row. Missing stats (like in historical data, or a custom league file) are treated as 0
export const getValueStatsRow = (ps: Partial<Record<ValueStat, number>>) => {
	const value = ps.av ?? 0;

	// Could happen in a custom league file with missing stats
	return Number.isNaN(value) ? 0 : value;
};

type BestPosRatingsRow = { pos: string; season: number };
type BestPosStatsRow = { season: number; tid?: number; av?: number };

const getPosBySeason = (ratings: BestPosRatingsRow[]) => {
	const posBySeason: Record<number, string> = {};

	for (const row of ratings) {
		if (row.pos !== undefined && row.season !== undefined) {
			posBySeason[row.season] = row.pos;
		}
	}

	return posBySeason;
};

const sumValueByPos = (
	stats: BestPosStatsRow[],
	posBySeason: Record<number, string>,
	tid: number | undefined,
) => {
	const posByEWA: Record<string, number> = {};
	for (const ps of stats) {
		const pos = posBySeason[ps.season];
		if ((ps.tid === tid || tid === undefined) && pos !== undefined) {
			posByEWA[pos] = (posByEWA[pos] ?? 0) + (ps.av ?? 0);
		}
	}

	return posByEWA;
};

type BestPosPlayer = {
	ratings: BestPosRatingsRow[];

	// tid is only needed if the tid parameter is defined. The rest are value stats for each sport
	stats: (BestPosStatsRow & Partial<Record<ValueStat | "ps", number>>)[];
};

// Ideally p should be a Player object, but a processed player object works too if it's in the right format
export const getBestPos = (
	p: BestPosPlayer,
	tid: number | undefined,
): string => {
	const posBySeason = getPosBySeason(p.ratings);
	const posByEWA = sumValueByPos(p.stats, posBySeason, tid);

	return (
		maxBy(Object.entries(posByEWA), ([, ewa]) => ewa)?.[0] ??
		p.ratings.at(-1)?.pos ??
		"?"
	);
};

const THRESHOLD_ADJUSTMENT: Record<string, number> = {
	WR: -12,
	TE: -12,
	LB: -5,
	CB: 4,
};

const getJerseyThreshold = (pos: string) =>
	Math.min(getThreshold(pos), 80) + (THRESHOLD_ADJUSTMENT[pos] ?? 0);

// score over 1 means eligible to be retired by AI
export const getScore = (p: Player, tid: number) => {
	let value = 0;
	for (const ps of p.stats) {
		if (ps.tid === tid) {
			value += getValueStatsRow(ps);
		}
	}

	const threshold = getJerseyThreshold(getBestPos(p, tid));
	return (
		value /
		(helpers.gameAndSeasonLengthScaleFactor() * g.get("hofFactor") * threshold)
	);
};

type RetiredJerseys = NonNullable<Team["retiredJerseyNumbers"]>;

const MAX_JERSEYS_BEFORE_RETIRING = MAX_RETIRED_JERSEY_NUMBERS_PER_AI_TEAM - 1;

const worstJersey = (jerseys: RetiredJerseys): RetiredJerseys[number] =>
	orderBy(jerseys, "score", "asc")[0]!;

// If too many retired jerseys, delete them until we have a free space. Returns false when every existing retired jersey outranks this one
const makeRoomForRetiredJersey = (t: Team, score: number) => {
	while (t.retiredJerseyNumbers) {
		if (t.retiredJerseyNumbers.length <= MAX_JERSEYS_BEFORE_RETIRING) {
			break;
		}
		const worst = worstJersey(t.retiredJerseyNumbers);
		if (worst.score !== undefined && worst.score > score) {
			return false;
		}
		t.retiredJerseyNumbers = t.retiredJerseyNumbers.filter(
			(row) => row !== worst,
		);
	}

	return true;
};

const announceRetiredJersey = (p: Player, t: Team, number: string) => {
	logEvent({
		type: "retiredJersey",
		text: `The ${t.region} ${t.name} retired <a href="${helpers.leagueUrl([
			"player",
			p.pid,
		])}">${p.firstName} ${p.lastName}</a>'s #${number}.`,
		showNotification: false,
		pids: [p.pid],
		tids: [t.tid],
		score: 20,
	});
};

type RetireJersey = { number: string; p: Player; score: number; tid: number };

// Last season player played for team
const lastSeasonWithTeam = (p: Player, tid: number, fallback: number) =>
	p.stats.findLast((row) => row.tid === tid)?.season ?? fallback;

const buildRetiredJersey = ({ number, p, score, tid }: RetireJersey) => {
	const seasonRetired = g.get("season");
	const seasonTeamInfo = lastSeasonWithTeam(p, tid, seasonRetired);
	return { number, seasonRetired, seasonTeamInfo, pid: p.pid, text: "", score };
};

const retireJerseyNumber = async (inputs: RetireJersey) => {
	const t = await idb.cache.teams.get(inputs.tid);
	if (!t) {
		return;
	}

	t.retiredJerseyNumbers ??= [];
	if (!makeRoomForRetiredJersey(t, inputs.score)) {
		return;
	}

	t.retiredJerseyNumbers.push(buildRetiredJersey(inputs));
	await idb.cache.teams.put(t);

	announceRetiredJersey(inputs.p, t, inputs.number);
};

// Figure out most common jersey number
const getValuesByJerseyNumber = (p: Player, tid: number) => {
	const valuesByJerseyNumber = new Map<string, number>();
	for (const ps of p.stats) {
		if (ps.tid !== tid || ps.jerseyNumber === undefined) {
			continue;
		}
		const value = getValueStatsRow(ps);
		const prevValue = valuesByJerseyNumber.get(ps.jerseyNumber) ?? 0;
		valuesByJerseyNumber.set(ps.jerseyNumber, prevValue + value);
	}

	return valuesByJerseyNumber;
};

const getMostValuableJerseyNumber = (
	valuesByJerseyNumber: Map<string, number>,
) => {
	let number: string | undefined;
	let maxValue = -Infinity;
	for (const [jerseyNumber, value] of valuesByJerseyNumber) {
		if (value > maxValue) {
			maxValue = value;
			number = jerseyNumber;
		}
	}

	return number;
};

const getScoresByTid = (p: Player) => {
	const scoresByTid = new Map<number, number>();
	for (const ps of p.stats) {
		if (!scoresByTid.has(ps.tid)) {
			scoresByTid.set(ps.tid, getScore(p, ps.tid));
		}
	}
	return scoresByTid;
};

// Find team he played the most with
const checkJerseyNumberRetirement = async (p: Player) => {
	if (!g.get("aiJerseyRetirement")) {
		return;
	}

	for (const [tid, score] of getScoresByTid(p)) {
		if (score <= 1) {
			continue;
		}
		const values = getValuesByJerseyNumber(p, tid);
		if (values.size === 0) {
			return;
		}
		const number = getMostValuableJerseyNumber(values);
		// Only for AI teams!
		if (number !== undefined && !userControlsTeam(tid)) {
			await retireJerseyNumber({ number, p, score, tid });
		}
	}
};

export default checkJerseyNumberRetirement;
