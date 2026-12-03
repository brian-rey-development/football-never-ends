import { PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { getSalariesTotal } from "../../core/player/format/index.ts";
import { withInjuryReports } from "../../core/player/injuryDrops.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { challengeNoRatingsText, col, tidAndSeasonToAbbrev } from "./shared.ts";
import type { SpecBuilder } from "./types.ts";

const injuredGames = (p: Player) => {
	let sum = 0;
	for (const ps of p.injuries) {
		sum += ps.games;
	}
	return { value: sum };
};

export const gamesInjured: SpecBuilder = () => ({
	title: "Most Games Injured",
	description: "Players with the most total games missed due to injury.",
	extraCols: [col(["most", "value"], "Games")],
	filter: (p) => p.injuries.length > 0,
	getValue: injuredGames,
});

const gamesWithoutPlayoffs = (p: Player) => {
	let sum = 0;
	for (const ps of p.stats) {
		const numRounds = g.get("numGamesPlayoffSeries", ps.season).length;
		if (numRounds > 0) {
			sum += ps.gp ?? 0;
		}
	}
	return { value: sum };
};

export const gamesNoPlayoffs: SpecBuilder = () => ({
	title: "Most Games, No Playoffs",
	description:
		"These are the players who played the most career games while never making the playoffs.",
	extraCols: [],
	filter: (p) => p.stats.length > 0 && !p.stats.some((ps) => ps.playoffs),
	getValue: gamesWithoutPlayoffs,
});

const numTeams = (p: Player) => {
	const tids = p.stats.filter((s) => (s.gp ?? 0) > 0).map((s) => s.tid);
	return { value: new Set(tids).size };
};

export const teams: SpecBuilder = () => ({
	title: "Most Teams",
	description: "These are the players who played for the most teams",
	extraCols: [col(["most", "value"], "# Teams")],
	getValue: numTeams,
});

const lifespan = (p: Player) => {
	const age =
		typeof p.diedYear === "number"
			? p.diedYear - p.born.year
			: g.get("season") - p.born.year;
	return { value: age };
};

export const oldestFormerPlayers: SpecBuilder = () => ({
	title: "Oldest Former Players",
	description: "These are the players who lived the longest.",
	extraCols: [
		col(["most", "value"], "Age"),
		col(["born", "year"], "Born"),
		col("diedYear", "Died"),
	],
	getValue: lifespan,
});

export const earnings: SpecBuilder = () => ({
	title: "Career Earnings",
	description:
		"These are the players who made the most money in their careers.",
	extraCols: [col(["most", "value"], "Amount")],
	getValue: (p) => {
		return {
			value: getSalariesTotal(p),
		};
	},
});

const timesTraded = (p: Player) => {
	if (!p.transactions) {
		return;
	}
	const value = p.transactions.filter((t) => t.type === "trade").length;
	if (value === 0) {
		return;
	}

	return { value };
};

export const traded: SpecBuilder = () => ({
	title: "Most Times Traded",
	description:
		"These are the players who were traded the most number of times in their careers.",
	extraCols: [col(["most", "value"], "# Trades")],
	getValue: timesTraded,
});

type Stint = { tid: number; numSeasons: number; gp: number; season: number };

const getLongestStint = (stats: Player["stats"]): Stint | undefined => {
	let longest: Stint | undefined;
	const statsByTid = Map.groupBy(
		stats.filter((ps) => !ps.playoffs),
		(ps) => ps.tid,
	);
	for (const [tid, rows] of statsByTid) {
		const numSeasons = new Set(rows.map((row) => row.season)).size;
		if (numSeasons > (longest?.numSeasons ?? 0)) {
			// Last season, for historical abbrev computation
			const season = rows.at(-1)!.season;
			const gp = rows.reduce((sum, ps) => sum + (ps.gp ?? 0), 0);
			longest = { tid, numSeasons, gp, season };
		}
	}
	return longest;
};

const longestStint = (p: Player) => {
	const stint = getLongestStint(p.stats);
	if (!stint) {
		return;
	}

	return {
		value: stint.numSeasons,
		extra: { gp: stint.gp, tid: stint.tid, season: stint.season },
	};
};

export const oneTeam: SpecBuilder = () => ({
	title: "Most Years on One Team",
	description:
		"These are the players who played the most seasons for a single team.",
	extraCols: [
		col(["most", "value"], "# Seasons"),
		col(["most", "extra", "gp"], "stat:gp"),
		col(["most", "extra"], "Team"),
	],
	getValue: longestStint,
	after: tidAndSeasonToAbbrev,
});

const oldestSeason = (p: Player) => {
	let maxAge = 0;
	let season: number | undefined;
	let tid: number | undefined;
	for (const ps of p.stats) {
		if ((ps.gp ?? 0) > 0) {
			const age = ps.season - p.born.year;
			if (age > maxAge) {
				maxAge = age;
				season = ps.season;
				tid = ps.tid;
			}
		}
	}
	return { maxAge, season, tid };
};

const oldestGame = (p: Player) => {
	const { maxAge, season, tid } = oldestSeason(p);
	if (season === undefined) {
		return;
	}

	return {
		value: maxAge,
		ovrRow: p.ratings.find((pr) => pr.season === season),
		extra: { season, tid },
	};
};

export const oldest: SpecBuilder = () => ({
	title: "Oldest to Play in a Game",
	description: "These are the oldest players who ever played in a game.",
	extraCols: [
		col(["most", "value"], "Age"),
		col(["most", "extra", "season"], "Season"),
		col(["most", "extra"], "Team"),
		col(["most", "extra", "ovr"], "Ovr"),
	],
	getValue: oldestGame,
	after: tidAndSeasonToAbbrev,
});

const findWorstInjury = (p: Player) => {
	let maxOvrDrop = 0;
	let injuryType;
	let injurySeason;
	for (const injury of withInjuryReports(p, g.get("userTid"))) {
		if (injury.ovrDrop !== undefined && injury.ovrDrop > maxOvrDrop) {
			maxOvrDrop = injury.ovrDrop;

			// Somehow propagate these through
			injuryType = injury.type;
			injurySeason = injury.season;
		}
	}
	return { maxOvrDrop, injuryType, injurySeason };
};

const worstInjury = (p: Player) => {
	const { maxOvrDrop, injuryType, injurySeason } = findWorstInjury(p);
	if (maxOvrDrop === 0) {
		return;
	}

	return {
		value: maxOvrDrop,
		extra: { type: injuryType, season: injurySeason },
	};
};

const worstInjuriesDescription = () => {
	let description =
		"These are the players who experienced the largest ovr drops after injuries. Drops are only known for your own players.";
	if (g.get("challengeNoRatings")) {
		description += challengeNoRatingsText;
	}
	return description;
};

export const worstInjuries: SpecBuilder = () => ({
	title: "Worst Injuries",
	description: worstInjuriesDescription(),
	extraCols: [
		col(["most", "extra", "type"], "Injury"),
		col(["most", "extra", "season"], "Season"),
		col(["most", "value"], "Ovr Drop"),
	],
	filter: (p) =>
		p.injuries.length > 0 &&
		(!g.get("challengeNoRatings") || p.tid === PLAYER.RETIRED),
	getValue: worstInjury,
});

const countRetiredJerseysByPid = async () => {
	const allTeams = await idb.cache.teams.getAll();
	const retiredJerseyNumbersByPid: Record<number, number> = {};
	for (const t of allTeams) {
		for (const { pid } of t.retiredJerseyNumbers ?? []) {
			if (pid !== undefined) {
				retiredJerseyNumbersByPid[pid] ??= 0;
				retiredJerseyNumbersByPid[pid] += 1;
			}
		}
	}
	return retiredJerseyNumbersByPid;
};

export const retiredJerseyNumbers: SpecBuilder = async () => {
	const retiredJerseyNumbersByPid = await countRetiredJerseysByPid();

	return {
		title: "Most Retired Jersey Numbers",
		description:
			"These are the players who have the most jersey numbers retired (minimum 2). Two numbers retired by the same team counts, as does the same number retired by different teams.",
		extraCols: [col(["most", "value"], "# Jerseys")],
		getValue: (p) => {
			const value = retiredJerseyNumbersByPid[p.pid];
			if (value === undefined || value <= 1) {
				return;
			}
			return { value };
		},
	};
};
