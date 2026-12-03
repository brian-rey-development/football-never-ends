import { PHASE } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import {
	ORDER_TEAMS_SEASON_ATTRS,
	ORDER_TEAMS_STATS,
	orderTeams,
	type BaseTeam,
} from "../../util/orderTeams.ts";
import type { DraftPickWithoutKey } from "../../../common/types/draft.ts";
import type { DraftType } from "../../../common/types/gameAttributes.ts";
import {
	genPlayoffSeriesFromTeams,
	InvalidPlayoffSettingsError,
} from "../season/genPlayoffSeries.ts";
import { actualPhase } from "../../util/actualPhase.ts";
import { getFormattedAll } from "../team/getFormatted.ts";

/**
 * Football draft order
 * - order is based on playoff results
 * - tiebreaker is different than for playoffs, but i could probably get away with using the same one
 * - tied teams rotate (like 123 -> 231 -> 312 -> 123) in later rounds
 * - besides tiebreakers, order is same in all rounds
 */

const getWorstTeamByConf = <T extends Pick<BaseTeam, "seasonAttrs">>(
	teamsOrdered: T[],
) => {
	const worstByConf = new Map<number, T>();
	for (const t of teamsOrdered) {
		if (!worstByConf.has(t.seasonAttrs.cid)) {
			worstByConf.set(t.seasonAttrs.cid, t);
		}
	}
	return worstByConf;
};

// For the coinFlip draft, the two teams in the coin flip are the worst non-playoff team in each conference, rather than the two worst overall. They need to be first in the list because the lottery takes its teams from the front. Everyone else keeps their order. If there aren't exactly 2 conferences, or a conference has no non-playoff team, the order is unchanged and the coin flip is between the two worst teams overall.
const moveCoinFlipTeamsToFront = <T extends Pick<BaseTeam, "seasonAttrs">>(
	nonPlayoffTeamsOrdered: T[],
): T[] => {
	if (g.get("confs", "current").length !== 2) {
		return nonPlayoffTeamsOrdered;
	}

	const worstByConf = getWorstTeamByConf(nonPlayoffTeamsOrdered);
	if (worstByConf.size !== 2) {
		return nonPlayoffTeamsOrdered;
	}

	const coinFlipTeams = nonPlayoffTeamsOrdered.filter(
		(t) => worstByConf.get(t.seasonAttrs.cid) === t,
	);
	return [
		...coinFlipTeams,
		...nonPlayoffTeamsOrdered.filter((t) => !coinFlipTeams.includes(t)),
	];
};

type PlayoffRoundTeam = BaseTeam & {
	seasonAttrs: {
		playoffRoundsWon: number;
	};
};

type OrderSettings = Parameters<typeof orderTeams>[2] | undefined;

const getRoundsWonRange = (playoffTeams: PlayoffRoundTeam[]) => {
	let min = Infinity;
	let max = -Infinity;
	for (const { seasonAttrs } of playoffTeams) {
		if (seasonAttrs.playoffRoundsWon < min) {
			min = seasonAttrs.playoffRoundsWon;
		}
		if (seasonAttrs.playoffRoundsWon > max) {
			max = seasonAttrs.playoffRoundsWon;
		}
	}
	return { min, max };
};

const orderPlayoffRound = async <T extends PlayoffRoundTeam>(
	playoffTeams: T[],
	allTeams: T[],
	settings: OrderSettings,
	roundsWon: number,
) => {
	const roundTeams = playoffTeams.filter(
		(t) => t.seasonAttrs.playoffRoundsWon === roundsWon,
	);
	return (await orderTeams(roundTeams, allTeams, settings)).reverse();
};

// Teams that were eliminated earlier pick earlier, and within a round of elimination teams are ordered by record
const orderPlayoffTeams = async <T extends PlayoffRoundTeam>(
	playoffTeams: T[],
	allTeams: T[],
	orderTeamsSettings: OrderSettings,
	checkForTies: ((teamsToCheck: T[]) => void) | undefined,
) => {
	const ordered: T[] = [];
	if (playoffTeams.length === 0) {
		return ordered;
	}

	const { min, max } = getRoundsWonRange(playoffTeams);
	for (let roundsWon = min; roundsWon <= max; roundsWon++) {
		const roundOrdered = await orderPlayoffRound(
			playoffTeams,
			allTeams,
			orderTeamsSettings,
			roundsWon,
		);
		checkForTies?.(roundOrdered);
		ordered.push(...roundOrdered);
	}
	return ordered;
};

// Order of teams in the first round before the lottery, given which teams made the playoffs. This is separate from getTeamsByRound so it can also be used on hypothetical standings
type FirstRoundTeamsParams<T extends PlayoffRoundTeam> = {
	allTeams: T[];

	// Like allTeams, but only teams with draft picks
	teams: T[];
	draftType: DraftType;
	tidPlayoffs: number[];
	orderTeamsSettings?: OrderSettings;
	checkForTies?: (teamsToCheck: T[]) => void;
};

// If division leaders matter for playoff seeding, then they should not matter here. But for expansion teams, that can cause a problem, if a new division is added at the same time, they will appear as the only member because they have no entry there
const orderNonPlayoffTeams = async <T extends PlayoffRoundTeam>(
	params: FirstRoundTeamsParams<T>,
) => {
	const { allTeams, draftType, tidPlayoffs, checkForTies } = params;
	const nonPlayoffTeams = params.teams.filter(
		(t) => t.seasonAttrs.playoffRoundsWon < 0 && !tidPlayoffs.includes(t.tid),
	);
	const nonPlayoffTeamsOrdered = (
		await orderTeams(nonPlayoffTeams, allTeams, {
			...params.orderTeamsSettings,
			skipDivisionLeaders: true,
		})
	).reverse();
	checkForTies?.(nonPlayoffTeamsOrdered);
	return draftType === "coinFlip"
		? moveCoinFlipTeamsToFront(nonPlayoffTeamsOrdered)
		: nonPlayoffTeamsOrdered;
};

export const getFirstRoundTeams = async <T extends PlayoffRoundTeam>(
	params: FirstRoundTeamsParams<T>,
) => {
	const { allTeams, teams, tidPlayoffs } = params;
	const nonPlayoffOrdered = await orderNonPlayoffTeams(params);

	const playoffTeams = teams.filter(
		(t) => t.seasonAttrs.playoffRoundsWon >= 0 || tidPlayoffs.includes(t.tid),
	);
	const playoffOrdered = await orderPlayoffTeams(
		playoffTeams,
		allTeams,
		params.orderTeamsSettings,
		params.checkForTies,
	);

	return {
		firstRound: [...nonPlayoffOrdered, ...playoffOrdered],
		playoffTeams,
	};
};

const loadTeamsForDraftOrder = () =>
	getFormattedAll({
		// draftLottery is needed by getLotteryChances, for COLA
		attrs: ["tid", "draftLottery"],
		seasonAttrs: [...ORDER_TEAMS_SEASON_ATTRS, "playoffRoundsWon"],
		stats: ORDER_TEAMS_STATS,
		season: g.get("season"),
		addDummySeason: true,
		active: true,
	});

type AllTeams = Awaited<ReturnType<typeof loadTeamsForDraftOrder>>;

// If the playoffs haven't started yet, need to project who would be in the playoffs
const projectTidPlayoffs = async (allTeams: AllTeams) => {
	const phase = actualPhase();

	if (phase >= PHASE.PLAYOFFS) {
		return [];
	}

	try {
		return (await genPlayoffSeriesFromTeams(allTeams)).tidPlayoffs;
	} catch (error) {
		// Project the draft order as if no teams make the playoffs. The user will be told about the invalid settings when the playoffs are supposed to start
		if (!(error instanceof InvalidPlayoffSettingsError)) {
			throw error;
		}
	}
	return [];
};

// Expansion teams and re-activated teams who did not play this season
const setWinpForUnplayedTeams = (teams: AllTeams) => {
	for (const t of teams) {
		if (
			t.seasonAttrs.won === 0 &&
			t.seasonAttrs.lost === 0 &&
			t.seasonAttrs.tied === 0
		) {
			t.seasonAttrs.winp = 0.5;
		}
	}
};

type DraftOrderTeam = AllTeams[number];

type TieInfo = Record<
	string,
	{
		// Some ties might not appear until the 2nd round, due to 1st round sorting factoring in playoffs
		rounds: number[];
		teams: DraftOrderTeam[];
	}
>;

const addTie = (ties: TieInfo, tiedTeams: DraftOrderTeam[], round: number) => {
	const key = JSON.stringify(tiedTeams.map((t) => t.tid).sort((a, b) => a - b));

	if (!ties[key]) {
		ties[key] = { rounds: [round], teams: tiedTeams };
	} else {
		ties[key].rounds.push(round);
	}
};

const findTiedGroups = (teamsToCheck: DraftOrderTeam[], usePts: boolean) => {
	const groups: DraftOrderTeam[][] = [];
	let tiedValue;
	let tiedTeams: DraftOrderTeam[] = [];
	for (const t of teamsToCheck) {
		const newTiedValue = usePts ? t.seasonAttrs.pts : t.seasonAttrs.winp;
		if (newTiedValue === tiedValue) {
			tiedTeams.push(t);
		} else {
			if (tiedTeams.length > 1) {
				groups.push(tiedTeams);
			}
			tiedValue = newTiedValue;
			tiedTeams = [t];
		}
	}

	if (tiedTeams.length > 1) {
		groups.push(tiedTeams);
	}
	return groups;
};

const createTieTracker = () => {
	const usePts = g.get("pointsFormula", "current") !== "";

	const ties: TieInfo = {};

	const checkForTies = (teamsToCheck: DraftOrderTeam[], round: number) => {
		for (const tiedTeams of findTiedGroups(teamsToCheck, usePts)) {
			addTie(ties, tiedTeams, round);
		}
	};

	return { ties, checkForTies };
};

// Still needs to be adjusted for tiebreakers each round
const buildRounds = (
	firstRound: DraftOrderTeam[],
	checkForTies: (teamsToCheck: DraftOrderTeam[], round: number) => void,
) => {
	const teamsByRound: DraftOrderTeam[][] = [];
	const numDraftRounds = g.get("numDraftRounds");
	for (let i = 0; i < numDraftRounds; i++) {
		if (i !== 0) {
			checkForTies(firstRound, i + 1);
		}
		teamsByRound.push([...firstRound]);
	}
	return teamsByRound;
};

const getTeamsByRound = async (
	draftType: DraftType,
	draftPicksIndexed: DraftPickWithoutKey[][],
) => {
	const allTeams = await loadTeamsForDraftOrder();

	const tidPlayoffs = await projectTidPlayoffs(allTeams);

	// Handle teams without draft picks (for challengeNoDraftPicks)
	const teams = allTeams.filter((t) => !!draftPicksIndexed[t.tid]);

	setWinpForUnplayedTeams(teams);

	// Many special cases in first round
	const { ties, checkForTies } = createTieTracker();

	const { firstRound } = await getFirstRoundTeams({
		allTeams,
		teams,
		draftType,
		tidPlayoffs,
		checkForTies: (teamsToCheck) => checkForTies(teamsToCheck, 1),
	});

	return { teamsByRound: buildRounds(firstRound, checkForTies), ties };
};

export default getTeamsByRound;
