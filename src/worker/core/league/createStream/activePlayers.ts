import { PLAYER } from "../../../../common/constants.ts";
import { shuffle } from "../../../../common/random.ts";
import type { PlayerWithoutKey } from "../../../../common/types/player.ts";
import type { RealPlayerPhotos } from "../../../../common/schemas.ts";
import type {
	Team,
	TeamSeasonWithoutKey,
} from "../../../../common/types/team.ts";
import { last } from "@fne/kernel";
import g from "../../../util/g.ts";
import { getNumPlayersTradedAwayNormalized } from "../../player/getNumPlayersTradedAwayNormalized.ts";
import addDraftProspects from "../create/addDraftProspects.ts";
import { createRandomPlayers } from "../create/createRandomPlayers.ts";
import processPlayerNewLeague from "../processPlayerNewLeague.ts";
import type {
	CustomTeamPlayer,
	ExtraFromStream,
	NewLeaguePlayer,
	TeamInfo,
} from "./types.ts";
import getRookieSalaries from "../../draft/getRookieSalaries.ts";
import { getRookieSalary } from "../../draft/getRookieSalary.ts";
import setContractDemand from "../../player/setContractDemand.ts";
import teamOvr from "../../team/ovr.ts";

type Row = { tid: number };

const CONTENDING_OVR = 60;

// A player who is not a free agent or a draft prospect is on a team. Checking tid keeps draft prospects from being swapped with established players
const isOnTeam = (p: Row) => p.tid > PLAYER.FREE_AGENT;

// Shuffle each set of tids individually, because if we did all at once, rosters might wind up unbalanced
const shuffledTids = (activeTids: number[], count: number) => {
	const playerTids: number[] = [];
	while (playerTids.length < count) {
		const shuffled = [...activeTids];
		shuffle(shuffled);
		playerTids.push(...shuffled);
	}
	return playerTids;
};

const moveToTeam = (p: PlayerWithoutKey, tid: number) => {
	p.tid = tid;

	const lastStats = p.stats?.at(-1);
	if (lastStats) {
		lastStats.tid = tid;
		p.statsTids = [...(p.statsTids ?? []), tid];
	}
};

/** Moves every player on a team to a random active team, with the same number of players on each. */
export const shuffleRosters = (
	activePlayers: PlayerWithoutKey[],
	activeTids: number[],
) => {
	const playerTids = shuffledTids(
		activeTids,
		activePlayers.filter(isOnTeam).length,
	);

	for (const p of activePlayers) {
		p.transactions = [];

		if (isOnTeam(p)) {
			moveToTeam(p, playerTids.pop()!);
		}
	}
};

const tradedAwayByTid = (
	teams: Team[],
	teamSeasons: TeamSeasonWithoutKey[],
	season: number,
) => {
	const byTid = Object.groupBy(
		teamSeasons.filter((row) => row.season >= season - 2),
		(row) => row.tid,
	);
	const normalized: Record<number, number> = {};
	for (const t of teams) {
		if (!t.disabled) {
			normalized[t.tid] = getNumPlayersTradedAwayNormalized(
				byTid[t.tid] ?? [],
				season,
			);
		}
	}
	return normalized;
};

/** Free agents who come without it get the number of players each team traded away, which the mood of a free agent reads. */
export const addTradedAwayToFreeAgents = (
	activePlayers: PlayerWithoutKey[],
	teams: Team[],
	teamSeasons: TeamSeasonWithoutKey[],
	season: number,
) => {
	let normalized: Record<number, number> | undefined;
	for (const p of activePlayers) {
		if (p.tid !== PLAYER.FREE_AGENT || p.numPlayersTradedAwayNormalized) {
			continue;
		}

		normalized ??= tradedAwayByTid(teams, teamSeasons, season);
		p.numPlayersTradedAwayNormalized = normalized;
	}
};

// Keep a player's seasons and birth year in step with the league, so a player from a file of another season does not look decades older or younger
const adjustSeasonPlayer = (p: CustomTeamPlayer) => {
	const diff = g.get("season") - p.ratings!.at(-1)!.season;
	if (diff === 0) {
		return;
	}

	for (const key of ["awards", "injuries", "ratings"] as const) {
		for (const row of p[key] ?? []) {
			row.season += diff;
		}
	}

	p.born!.year += diff;

	if (p.draft) {
		p.draft.year += diff;
	}
};

const clearGeneratedFields = (p: CustomTeamPlayer, tid: number) => {
	delete p.pid;
	delete p.relatives;
	delete p.transactions;
	delete p.contracts;
	delete p.owedByTids;
	delete p.contractDemand;
	delete p.awards;
	delete p.hof;
	delete p.diedYear;
	p.gamesUntilTradable = 0;
	p.ptModifier = 1;
	p.stats = [];
	p.tid = tid;
};

type CustomPlayerParams = {
	activeTids: number[];
	hasRookieContracts: boolean | undefined;
	noStartingInjuries: boolean;
	realPlayerPhotos: RealPlayerPhotos | undefined;
};

// This may not be ideal for a season before the rookie contract scale existed, but whatever
const setRookieSalary = (p: NewLeaguePlayer, rookieSalaries: number[]) => {
	// Not temp, so this won't be normalized. Then it becomes his contract in finalizeActivePlayers.
	setContractDemand(p, {
		amount: getRookieSalary(p.draft, rookieSalaries),
		exp: p.contractDemand!.exp,
		rookie: true,
	});
};

type CustomPlayerContext = {
	tid: number;
	params: CustomPlayerParams;
	rookieSalaries: number[] | undefined;
};

const processCustomPlayer = async (
	p: CustomTeamPlayer,
	{ tid, params, rookieSalaries }: CustomPlayerContext,
) => {
	clearGeneratedFields(p, tid);
	adjustSeasonPlayer(p);

	const p2 = await processPlayerNewLeague({
		p,
		...params,
	});
	if (p2.rookieContract && rookieSalaries) {
		setRookieSalary(p2, rookieSalaries);
	}

	// Do this after processPlayerNewLeague so it can impute rookie contract status based on draft round
	p2.draft = { ...p2.draft, tid: -1, originalTid: -1, round: 0, pick: 0 };
	return p2;
};

const buildCustomPlayers = async (
	customTeams: TeamInfo[],
	params: CustomPlayerParams,
) => {
	const rookieSalaries = g.get("draftPickAutoContract")
		? getRookieSalaries()
		: undefined;
	const custom: PlayerWithoutKey[] = [];
	for (const t of customTeams) {
		for (const p of t.players!) {
			custom.push(
				await processCustomPlayer(p, { tid: t.tid, params, rookieSalaries }),
			);
		}
	}
	return custom;
};

/** If players are specified for some team on import (from CustomizeTeams), they replace the randomly generated players of that team. */
const replaceWithCustomPlayers = async (
	activePlayers: PlayerWithoutKey[],
	teamInfos: TeamInfo[],
	params: CustomPlayerParams,
) => {
	const customTeams = teamInfos.filter((t) => t.usePlayers && t.players);
	if (customTeams.length === 0) {
		return activePlayers;
	}

	const custom = await buildCustomPlayers(customTeams, params);
	const replaced = new Set(customTeams.map((t) => t.tid));
	return [...activePlayers.filter((p) => !replaced.has(p.tid)), ...custom];
};

type ChooseProps = {
	extraFromStream: ExtraFromStream;
	teamInfos: TeamInfo[];
	teams: Team[];
	activeTids: number[];
	params: CustomPlayerParams;
};

/** The players the new league starts with, from the file when it has some and otherwise random ones. */
export const chooseActivePlayers = async (props: ChooseProps) => {
	const { activePlayers: fromFile } = props.extraFromStream;
	const players =
		fromFile.length > 0
			? fromFile
			: await createRandomPlayers({
					activeTids: props.activeTids,
					teams: props.teams,
				});

	const activePlayers = await replaceWithCustomPlayers(
		players,
		props.teamInfos,
		props.params,
	);
	await addDraftProspects({ players: activePlayers });
	return activePlayers;
};

const strategyFor = (roster: PlayerWithoutKey[]) => {
	const ovr = teamOvr(
		roster.map((p) => ({
			injury: p.injury,
			value: p.value,
			ratings: last(p.ratings),
		})),
	);
	return ovr >= CONTENDING_OVR ? "contending" : "rebuilding";
};

/** Unless we got strategy from a league file, calculate it from how good the roster is. */
export const assignStrategies = (
	activePlayers: PlayerWithoutKey[],
	teams: Team[],
	teamInfos: TeamInfo[],
) => {
	const byTid = Object.groupBy(activePlayers, (p) => p.tid);
	for (const [i, t] of teams.entries()) {
		if (teamInfos[i]!.strategy === undefined) {
			t.strategy = strategyFor(byTid[i] ?? []);
		}
	}
};
