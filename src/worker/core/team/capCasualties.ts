import { PHASE, PLAYER } from "../../../common/constants.ts";
import { POSITION_COUNTS, positionCount } from "@fne/football";
import { capSavingsOnRelease } from "../../../common/contractGuarantees.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import type { Player } from "../../../common/types/player.ts";
import { orderBy } from "../../../common/utils.ts";
import { last } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { getPayrollSeason } from "../../util/getPayrollSeason.ts";
import { autoPlayStopsAt } from "../league/autoPlay.ts";
import { loadTraitContext } from "../executive/gm/index.ts";
import { capCeiling } from "../executive/index.ts";
import { KEY_POSITIONS_NEEDED } from "../freeAgents/getBest.ts";
import genContract from "../player/genContract.ts";
import release from "../player/release.ts";
import getPayroll from "./getPayroll.ts";

// Cap room an AI team wants before free agency, at least this share of the cap
const MIN_ROOM_SHARE = 0.06;
// Room for the best free agent at a thin position is worth chasing, but not beyond this share of the cap
const MAX_ROOM_SHARE = 0.15;
const MAX_CUTS_PER_TEAM = 6;
// A cut has to free this many minimum contracts, or it is not worth a roster spot
const MIN_SAVINGS_IN_MIN_CONTRACTS = 1.5;
// Salary has to exceed what the market pays for the player by this factor
const OVERPAID_RATIO = 1.25;
const VETERAN_AGE = 29;
const PRIME_AGE = 26;
const VETERAN_WEIGHT = 1.5;
const PRIME_WEIGHT = 1;
const YOUNG_WEIGHT = 0.5;
const DECLINE_WEIGHT = 1.25;
// A position keeps at least this share of its depth chart, which is about its starters
const POSITION_FLOOR_SHARE = 0.5;

type Candidate = { p: Player; pos: string; savings: number; score: number };

const positionOf = (p: Player) => last(p.ratings).pos;

const positionFloor = (pos: string) =>
	Math.max(
		KEY_POSITIONS_NEEDED[pos] ?? 1,
		Math.ceil((positionCount(pos) ?? 0) * POSITION_FLOOR_SHARE),
	);

const isHealthy = (p: Player) => p.injury.gamesRemaining === 0;

const ageWeight = (age: number) => {
	if (age >= VETERAN_AGE) {
		return VETERAN_WEIGHT;
	}
	return age >= PRIME_AGE ? PRIME_WEIGHT : YOUNG_WEIGHT;
};

// Injuries can add a second ratings row in the same season, so compare against the last row from an earlier one
const isDeclining = (p: Player) => {
	const current = last(p.ratings);
	const previous = p.ratings.findLast((row) => row.season < current.season);
	return previous !== undefined && current.ovr < previous.ovr;
};

const toCandidate = (p: Player, season: number): Candidate | undefined => {
	const contract = getCurrentContract(p);
	if (!contract || !isHealthy(p)) {
		return undefined;
	}
	const savings = capSavingsOnRelease(contract, season);
	if (savings < g.get("minContract") * MIN_SAVINGS_IN_MIN_CONTRACTS) {
		return undefined;
	}
	const worth = genContract(p, false).amount;
	if (savings < worth * OVERPAID_RATIO) {
		return undefined;
	}
	// The cuts are for next season, so age is measured then
	const age = season - p.born.year;
	const score =
		(savings - worth) * ageWeight(age) * (isDeclining(p) ? DECLINE_WEIGHT : 1);
	return { p, pos: positionOf(p), savings, score };
};

const countHealthyByPosition = (players: Player[]) => {
	const counts = new Map<string, number>();
	for (const p of players.filter(isHealthy)) {
		counts.set(positionOf(p), (counts.get(positionOf(p)) ?? 0) + 1);
	}
	return counts;
};

// The best free agent's ask at each position, which is what filling the hole would cost
const marketPriceByPosition = async () => {
	const prices = new Map<string, number>();
	const freeAgents = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);
	for (const p of freeAgents) {
		const ask = p.contractDemand?.amount ?? 0;
		prices.set(positionOf(p), Math.max(prices.get(positionOf(p)) ?? 0, ask));
	}
	return prices;
};

const targetRoom = (
	counts: Map<string, number>,
	prices: Map<string, number>,
) => {
	const cap = g.get("salaryCap");
	const needs = Object.keys(POSITION_COUNTS)
		.filter((pos) => (counts.get(pos) ?? 0) < positionFloor(pos))
		.map((pos) => prices.get(pos) ?? 0);
	return Math.min(
		Math.max(cap * MIN_ROOM_SHARE, ...needs),
		cap * MAX_ROOM_SHARE,
	);
};

const releaseAboveFloor = async (
	p: Candidate["p"],
	pos: string,
	counts: Map<string, number>,
) => {
	const count = counts.get(pos) ?? 0;
	if (count <= positionFloor(pos)) {
		return false;
	}
	await release(p, false);
	counts.set(pos, count - 1);
	return true;
};

const cutCandidates = async (
	candidates: Candidate[],
	counts: Map<string, number>,
	room: number,
	target: number,
) => {
	const cutPids: number[] = [];
	let remaining = room;
	for (const { p, pos, savings } of candidates) {
		if (remaining >= target || cutPids.length >= MAX_CUTS_PER_TEAM) {
			break;
		}
		if (await releaseAboveFloor(p, pos, counts)) {
			remaining += savings;
			cutPids.push(p.pid);
		}
	}
	return cutPids;
};

const clearRoomForTeam = async (
	tid: number,
	ceiling: number,
	prices: Map<string, number>,
) => {
	const season = getPayrollSeason(PHASE.FREE_AGENCY);
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const counts = countHealthyByPosition(players);
	const room = ceiling - (await getPayroll(tid, season));
	const target = targetRoom(counts, prices);
	if (room >= target) {
		return [];
	}
	const candidates = orderBy(
		players.flatMap((p) => toCandidate(p, season) ?? []),
		"score",
		"desc",
	);
	return cutCandidates(candidates, counts, room, target);
};

// The user decides for his own team when auto play stops here, like in newPhaseResignPlayers. Otherwise auto play and spectator mode leave every team to the AI.
const userDecidesFor = (tid: number) =>
	g.get("userTids").includes(tid) &&
	!g.get("spectator") &&
	(!local.autoPlayUntil ||
		autoPlayStopsAt(local.autoPlayUntil, g.get("season"), PHASE.FREE_AGENCY));

// AI teams cut players whose salary is no longer guaranteed and exceeds their market worth, like NFL cap casualties in March. Runs after re-signing and before free agency, so the released players are in the pool when the market opens. Returns the released pids.
const capCasualties = async (): Promise<number[]> => {
	if (g.get("salaryCapType") === "none") {
		return [];
	}
	const traits = await loadTraitContext();
	const prices = await marketPriceByPosition();
	const released: number[] = [];
	for (const t of await idb.cache.teams.getAll()) {
		if (t.disabled || userDecidesFor(t.tid)) {
			continue;
		}
		const ceiling = capCeiling(g.get("salaryCap"), traits.forTeam(t.tid));
		released.push(...(await clearRoomForTeam(t.tid, ceiling, prices)));
	}
	return released;
};

export default capCasualties;
