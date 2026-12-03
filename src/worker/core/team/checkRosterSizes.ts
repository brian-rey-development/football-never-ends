import { PLAYER } from "../../../common/constants.ts";
import { POSITION_COUNTS } from "@fne/football";
import rosterAutoSort from "./rosterAutoSort.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Team } from "../../../common/types/team.ts";
import { KEY_POSITIONS_NEEDED } from "../freeAgents/getBest.ts";
import { getContractDemand } from "../contract/index.ts";
import { maxBy, orderBy } from "../../../common/utils.ts";
import { last } from "@fne/kernel";
import {
	loadTeamPerception,
	type Perception,
} from "../player/teamPerception.ts";
import { userControlsTeam } from "../../util/userControlsTeam.ts";
import { type TeamTraits } from "../executive/index.ts";
import { loadTraitContext } from "../executive/gm/index.ts";
import { retentionKey } from "./retention.ts";
import { normalizeContractDemands } from "../freeAgents/normalizeContractDemands.ts";
import genRandomFreeAgent from "../player/genRandomFreeAgent.ts";
import release from "../player/release.ts";
import sign from "../player/sign.ts";

type Perceive = (tid: number, p: Player) => Perception;

const zeroCounts = (positions: object) =>
	Object.fromEntries(Object.keys(positions).map((pos) => [pos, 0]));

const countPositions = (players: Player[]) => {
	const counts: Record<string, number> = zeroCounts(POSITION_COUNTS);
	const countsHealthyKey: Record<string, number> =
		zeroCounts(KEY_POSITIONS_NEEDED);

	for (const p of players) {
		const pos = last(p.ratings).pos;

		if (counts[pos] !== undefined) {
			counts[pos] += 1;
		}

		if (countsHealthyKey[pos] !== undefined && p.injury.gamesRemaining === 0) {
			countsHealthyKey[pos] += 1;
		}
	}

	return { counts, countsHealthyKey };
};

type TeamValueInputs = {
	tid: number;
	players: Player[];
	perceive: Perceive;
	traits?: TeamTraits;
	strategy?: Team["strategy"];
};

// Lowest first
const sortByTeamValue = (inputs: TeamValueInputs) => {
	const { tid, perceive, traits, strategy } = inputs;
	return orderBy(
		inputs.players,
		(p) =>
			retentionKey(
				perceive(tid, p).value,
				traits?.draftedByGm(p.draft) ?? false,
				traits,
				strategy && { age: g.get("season") - p.born.year, strategy },
			),
		"asc",
	);
};

type PositionCounts = Record<string, number>;

// Only drop player from a position there is an excess of (no dropping your only kicker)
const isDroppable = (
	p: Player,
	counts: PositionCounts,
	countsHealthyKey: PositionCounts,
) => {
	const pos = last(p.ratings).pos;
	// Use 1 as fallback limit rather than POSITION_COUNTS[pos], just to be sure it's not some weird league where POSITION_COUNTS don't apply
	const needed = KEY_POSITIONS_NEEDED[pos] ?? 1;

	// If this is a key position and there is only one healthy player, keep the healthy player
	const onlyHealthyKey =
		(countsHealthyKey[pos] ?? Infinity) <= needed &&
		p.injury.gamesRemaining === 0;
	const atLimit = (counts[pos] ?? Infinity) <= needed;
	return !onlyHealthyKey && !atLimit;
};

const decrement = (counts: PositionCounts, pos: string) => {
	if (counts[pos] !== undefined) {
		counts[pos] -= 1;
	}
};

const uncount = (p: Player, ...allCounts: PositionCounts[]) => {
	const pos = last(p.ratings).pos;
	for (const counts of allCounts) {
		decrement(counts, pos);
	}
};

type DropInputs = TeamValueInputs & { numToDrop: number };

// Automatically drop lowest value players, as the team sees them, until we reach g.get("maxRosterSize")
const dropPlayers = async (inputs: DropInputs) => {
	const { counts, countsHealthyKey } = countPositions(inputs.players);

	const releasedPIDs = [];
	for (const p of sortByTeamValue(inputs)) {
		if (!isDroppable(p, counts, countsHealthyKey)) {
			continue;
		}

		uncount(p, counts, countsHealthyKey);
		await release(p, false);
		releasedPIDs.push(p.pid);

		if (releasedPIDs.length >= inputs.numToDrop) {
			break;
		}
	}

	return releasedPIDs;
};

// The best free agent from the team's point of view, removed from the pool so no other team signs him
const takeBestMinFreeAgent = (
	pool: Player[],
	tid: number,
	perceive: Perceive,
) => {
	const best = maxBy(pool, (p) => perceive(tid, p).value);
	if (best) {
		pool.splice(pool.indexOf(best), 1);
	}
	return best;
};

type RosterCheckContext = {
	minFreeAgents: Player[];
	releasedPIDs: number[];
	getPerceive: () => Promise<Perceive>;
	getTraits: () => Promise<TraitContext>;
};

type TraitContext = Awaited<ReturnType<typeof loadTraitContext>>;

const lazy = <T>(load: () => Promise<T>) => {
	let cached: T | undefined;
	return async () => (cached ??= await load());
};

const loadPerceive = async () => {
	const teams = await idb.cache.teams.getAll();
	return loadTeamPerception(
		teams.map((t) => t.tid),
		{ ovrs: false },
	);
};

// Loaded the first time a team needs to judge players, since most days no team does
const createRosterCheckContext = (): RosterCheckContext => ({
	minFreeAgents: [],
	releasedPIDs: [],
	getPerceive: lazy(loadPerceive),
	getTraits: lazy(loadTraitContext),
});

const getUserTeamErrorPrefix = (tid: number) => {
	if (g.get("userTids").length <= 1) {
		return "Your team has ";
	}
	return `The ${g.get("teamInfoCache")[tid]?.region} ${
		g.get("teamInfoCache")[tid]?.name
	} have `;
};

const getTooManyPlayersError = (tid: number) =>
	`${getUserTeamErrorPrefix(tid)}more than the maximum number of players (${g.get(
		"maxRosterSize",
	)}). You must remove players (by <a href="${helpers.leagueUrl([
		"roster",
	])}">releasing them from your roster</a> or through <a href="${helpers.leagueUrl(
		["trade"],
	)}">trades</a>) before continuing.`;

const getTooFewPlayersError = (tid: number) =>
	`${getUserTeamErrorPrefix(tid)}less than the minimum number of players (${g.get(
		"minRosterSize",
	)}). You must add players (through <a href="${helpers.leagueUrl([
		"free_agents",
	])}">free agency</a> or <a href="${helpers.leagueUrl([
		"trade",
	])}">trades</a>) before continuing.<br><br>Reminder: you can always sign free agents to ${helpers.formatCurrency(
		g.get("minContract") / 1000,
		"M",
		2,
	)}/yr contracts, even if you're over the cap!`;

const autoDropPlayers = async (
	context: RosterCheckContext,
	tid: number,
	players: Player[],
) => {
	const released = await dropPlayers({
		tid,
		players,
		numToDrop: players.length - g.get("maxRosterSize"),
		perceive: await context.getPerceive(),
		traits: (await context.getTraits()).forTeam(tid),
		strategy: (await idb.cache.teams.get(tid))?.strategy,
	});
	context.releasedPIDs.push(...released);
};

// See also core.phase
const pickFreeAgent = async (context: RosterCheckContext, tid: number) =>
	takeBestMinFreeAgent(
		context.minFreeAgents,
		tid,
		await context.getPerceive(),
	) ?? (await genRandomFreeAgent());

const autoAddPlayers = async (
	context: RosterCheckContext,
	tid: number,
	numPlayersOnRoster: number,
) => {
	for (let n = numPlayersOnRoster; n < g.get("minRosterSize"); n++) {
		const p = await pickFreeAgent(context, tid);
		await sign(p, tid, getContractDemand(p), g.get("phase"));
		await idb.cache.players.put(p);
	}
};

const enforceRosterLimits = async (
	context: RosterCheckContext,
	tid: number,
	players: Player[],
	isActiveUser: boolean,
) => {
	if (players.length > g.get("maxRosterSize")) {
		if (isActiveUser) {
			return getTooManyPlayersError(tid);
		}
		await autoDropPlayers(context, tid, players);
	} else if (players.length < g.get("minRosterSize")) {
		if (isActiveUser) {
			return getTooFewPlayersError(tid);
		}
		await autoAddPlayers(context, tid, players.length);
	}
};

// Returns an error message only for an active user team that breaks a roster limit
const checkRosterSize = async (
	context: RosterCheckContext,
	tid: number,
	isActiveUser: boolean,
) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const error = await enforceRosterLimits(context, tid, players, isActiveUser);

	// Auto sort rosters (except player's team)
	// This will sort all AI rosters before every game. Excessive? It could change some times, but usually it won't
	const t = await idb.cache.teams.get(tid);
	if (!isActiveUser || t?.keepRosterSorted) {
		await rosterAutoSort(tid);
	}

	return error;
};

// List of free agents looking for minimum contracts, sorted by value. This is used to bump teams up to the minimum roster size.
const loadMinContractFreeAgents = async () => {
	const players = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);

	const minFreeAgents: Player[] = [];
	for (const p of players) {
		if (getContractDemand(p).amount === g.get("minContract")) {
			minFreeAgents.push(p);
		}
	}
	return minFreeAgents;
};

const checkTeams = async (
	context: RosterCheckContext,
	userOrOther: "user" | "other",
) => {
	for (const t of await idb.cache.teams.getAll()) {
		const userTeamAndActive = userControlsTeam(t.tid);
		if (t.disabled || userTeamAndActive !== (userOrOther === "user")) {
			continue;
		}

		const error = await checkRosterSize(context, t.tid, userTeamAndActive);
		if (error) {
			return error;
		}
	}
};

/**
 * Check roster size limits
 *
 * If any AI team is over the maximum roster size, cut their worst players.
 * If any AI team is under the minimum roster size, sign minimum contract
 * players until the limit is reached. If the user's team is breaking one of
 * these roster size limits, display a warning.
 *
 * @memberOf core.team
 * @return {Promise.?string} Resolves to null if there is no error, or a string with the error message otherwise.
 */
const checkRosterSizes = async (
	userOrOther: "user" | "other",
): Promise<string | undefined> => {
	const context = createRosterCheckContext();
	context.minFreeAgents.push(...(await loadMinContractFreeAgents()));

	const userTeamSizeError = await checkTeams(context, userOrOther);

	if (context.releasedPIDs.length > 0) {
		await normalizeContractDemands({
			type: "dummyExpiringContracts",
			pids: context.releasedPIDs,
		});
	}

	return userTeamSizeError;
};

export default checkRosterSizes;
