import type { Div } from "../../../../common/types/gameAttributes.ts";
import {
	LEVELS,
	type Level,
	type MyTeam,
	type NewScheduleGoodSettings,
	type NumGamesTargets,
	type NumGamesTargetsByDid,
	type TeamsByLevel,
	type TeamsGroupedByDid,
} from "./types.ts";

export const getNumGames = (
	settings: NewScheduleGoodSettings,
	ignoreNumGamesDivConf: boolean,
) => {
	return {
		numGames: settings.numGames,
		numGamesDiv: ignoreNumGamesDivConf ? null : settings.numGamesDiv,
		numGamesConf: ignoreNumGamesDivConf ? null : settings.numGamesConf,
	};
};

const isDiv = (t: MyTeam, div: Div) => t.seasonAttrs.did === div.did;
const isConf = (t: MyTeam, div: Div) =>
	t.seasonAttrs.did !== div.did && t.seasonAttrs.cid === div.cid;

// Only label same-division teams as div if numGamesDiv is set. Otherwise, put them in conf (if same-conference and if numGamesConf is set) or other.
const getTeamLevel = (
	t: MyTeam,
	div: Div,
	{ numGamesDiv, numGamesConf }: NumGamesInfo,
): Level => {
	if (numGamesDiv !== null && isDiv(t, div)) {
		return "div";
	}
	const inConf = isConf(t, div) || (numGamesDiv === null && isDiv(t, div));
	return numGamesConf !== null && inConf ? "conf" : "other";
};

const groupTeamsForDiv = (
	teams: MyTeam[],
	div: Div,
	numGamesInfo: NumGamesInfo,
): TeamsByLevel => {
	const grouped: TeamsByLevel = { div: [], conf: [], other: [] };
	for (const t of teams) {
		grouped[getTeamLevel(t, div, numGamesInfo)].push(t);
	}
	return grouped;
};

export const groupTeamsByDid = (
	teams: MyTeam[],
	settings: NewScheduleGoodSettings,
	ignoreNumGamesDivConf: boolean,
) => {
	const numGamesInfo = getNumGames(settings, ignoreNumGamesDivConf);
	const teamsGroupedByDid: Record<number, TeamsByLevel> = {};
	for (const div of settings.divs) {
		teamsGroupedByDid[div.did] = groupTeamsForDiv(teams, div, numGamesInfo);
	}
	return teamsGroupedByDid;
};

type NumGamesInfo = ReturnType<typeof getNumGames>;

const getMissingTeamsError = (
	level: Level,
	numGamesNeeded: number,
	div: Div,
) => {
	if (level === "div") {
		return `Team needs ${numGamesNeeded} division games but there are no other teams in the ${div.name} division.`;
	} else if (level === "conf") {
		return `Team needs ${numGamesNeeded} conference games outside its division, but the ${div.name} division is the only division in its conference.`;
	} else {
		return `Team needs ${numGamesNeeded} non-conference games, but there is only one conference.`;
	}
};

// The group containing the current team has one team fewer to play
const getOwnGroupLevel = (numGamesInfo: NumGamesInfo): Level => {
	if (numGamesInfo.numGamesDiv !== null) {
		return "div";
	}
	return numGamesInfo.numGamesConf !== null ? "conf" : "other";
};

const getDenominators = (
	numActiveTeams: number,
	divSize: number,
	confSize: number,
	numGamesInfo: NumGamesInfo,
) => {
	const denominators = {
		div: divSize,
		conf: confSize,
		other: numActiveTeams - confSize - divSize,
	};
	denominators[getOwnGroupLevel(numGamesInfo)] -= 1;
	return denominators;
};

const splitEvenly = (
	numerators: Record<Level, number>,
	denominators: Record<Level, number>,
	level: Level,
) => {
	return denominators[level] > 0
		? Math.floor(numerators[level] / denominators[level])
		: 0;
};

const getExcess = (
	numerators: Record<Level, number>,
	denominators: Record<Level, number>,
	level: Level,
) => {
	return denominators[level] > 0 ? numerators[level] % denominators[level] : 0;
};

const makeNumGamesTargets = (
	numerators: Record<Level, number>,
	denominators: Record<Level, number>,
): NumGamesTargets => {
	return {
		perTeam: {
			div: splitEvenly(numerators, denominators, "div"),
			conf: splitEvenly(numerators, denominators, "conf"),
			other: splitEvenly(numerators, denominators, "other"),
		},
		excess: {
			div: getExcess(numerators, denominators, "div"),
			conf: getExcess(numerators, denominators, "conf"),
			other: getExcess(numerators, denominators, "other"),
		},
	};
};

const getNumerators = (numGamesInfo: NumGamesInfo): Record<Level, number> => {
	// 0 if null, because those teams will get lumped into "other" in groupTeamsByDid
	const numGamesDiv = numGamesInfo.numGamesDiv ?? 0;
	const numGamesConf = numGamesInfo.numGamesConf ?? 0;

	return {
		div: numGamesDiv,
		conf: numGamesConf,
		other: numGamesInfo.numGames - numGamesDiv - numGamesConf,
	};
};

const findMissingTeamsError = (
	numerators: Record<Level, number>,
	denominators: Record<Level, number>,
	div: Div,
) => {
	for (const level of LEVELS) {
		if (denominators[level] === 0 && numerators[level] > 0) {
			return getMissingTeamsError(level, numerators[level], div);
		}
	}
};

type TargetContext = {
	numActiveTeams: number;
	teamsGroupedByDid: TeamsGroupedByDid;
	numGamesInfo: NumGamesInfo;
	numerators: Record<Level, number>;
};

// Undefined when the division has no teams to play, or an error message when the settings can't be met
const getTargetsForDiv = (div: Div, ctx: TargetContext) => {
	const groups = ctx.teamsGroupedByDid[div.did]!;
	const divSize = groups.div.length;
	if (divSize === 0 && ctx.numGamesInfo.numGamesDiv !== null) {
		return undefined;
	}

	const confSize = groups.conf.length;
	const { numActiveTeams, numGamesInfo, numerators } = ctx;
	const denominators = getDenominators(
		numActiveTeams,
		divSize,
		confSize,
		numGamesInfo,
	);
	return (
		findMissingTeamsError(numerators, denominators, div) ??
		makeNumGamesTargets(numerators, denominators)
	);
};

const collectTargets = (divs: Div[], ctx: TargetContext) => {
	const numGamesTargetsByDid: NumGamesTargetsByDid = {};
	for (const div of divs) {
		const targets = getTargetsForDiv(div, ctx);
		if (typeof targets === "string") {
			return targets;
		}
		if (targets) {
			numGamesTargetsByDid[div.did] = targets;
		}
	}
	return numGamesTargetsByDid;
};

export const getNumGamesTargetsByDid = (
	teams: MyTeam[],
	teamsGroupedByDid: TeamsGroupedByDid,
	settings: NewScheduleGoodSettings,
	ignoreNumGamesDivConf: boolean,
) => {
	const numGamesInfo = getNumGames(settings, ignoreNumGamesDivConf);
	const numerators = getNumerators(numGamesInfo);
	if (numerators.other < 0) {
		return "Can't have more division and conference games than total games.";
	}

	const numActiveTeams = teams.length;
	const ctx = { numActiveTeams, teamsGroupedByDid, numGamesInfo, numerators };
	return collectTargets(settings.divs, ctx);
};
