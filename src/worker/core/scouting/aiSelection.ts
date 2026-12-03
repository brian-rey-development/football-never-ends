import { levelToEffect } from "@fne/football";
import { getSdContext, skillVariance } from "./estimate/liveEstimator.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import {
	AI_CANDIDATE_POOL,
	AI_DRAFT_HALF_WINDOW,
	getReportsPerWeek,
} from "../../../common/scoutingReports.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import { orderBy } from "../../../common/utils.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import getOrder from "../draft/getOrder.ts";
import { getScoutingLevel } from "./estimate/levels.ts";
import { getConsensusValue } from "../player/teamPerception.ts";

export type Spending = { tid: number; pids: number[] };

export type Candidate = { pid: number; p: Player; value: number };

// The most a candidate can score for any of the teams choosing
type Capped = Candidate & { cap: number };

type Pool = {
	// Best by what the market thinks first
	candidates: Candidate[];

	// Whether a team only looks at the players around its own picks
	aroundPicks: boolean;
};

const DRAFT_PHASES = new Set<Phase>([PHASE.DRAFT_LOTTERY, PHASE.DRAFT]);

// A team that is on no player's books, so a context made for it has no days with the player and no reports on him
const NO_KNOWLEDGE_TID = -1001;

// What the whole market thinks of each player, best first, so a team's choice rests on a board every team could build and not on the truth
const rankByMarket = (players: Player[]): Candidate[] =>
	orderBy(
		players.map((p) => ({
			p,
			pid: p.pid,
			value: Math.max(0, getConsensusValue(p)),
		})),
		["value", "pid"],
		["desc", "asc"],
	);

const loadProspects = async () =>
	(
		await idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED)
	).filter((p) => p.draft.year === g.get("season"));

const loadFreeAgents = () =>
	idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT);

const loadRostered = () =>
	idb.cache.players.indexGetAll("playersByTid", [0, Infinity]);

const byValue = (a: Candidate, b: Candidate) =>
	b.value - a.value || a.pid - b.pid;

const topCandidates = (ranked: Candidate[]) =>
	ranked.slice(0, AI_CANDIDATE_POOL);

const loadInSeasonCandidates = async () => {
	const targets = rankByMarket(await loadRostered());
	const prospects = rankByMarket(await loadProspects());
	return [...topCandidates(targets), ...topCandidates(prospects)].toSorted(
		byValue,
	);
};

// Through the year a team has two things to look at, the players it could trade for and the class that will be drafted next, and its weeks go to whichever it is least sure about
export const loadPool = async (phase: Phase): Promise<Pool> => {
	if (DRAFT_PHASES.has(phase)) {
		const candidates = rankByMarket(await loadProspects());
		return { candidates, aroundPicks: true };
	}
	if (phase === PHASE.FREE_AGENCY) {
		const candidates = topCandidates(rankByMarket(await loadFreeAgents()));
		return { candidates, aroundPicks: false };
	}
	return { candidates: await loadInSeasonCandidates(), aroundPicks: false };
};

// Before the lottery is run a pick has no number, so the record of the team that owns it says where it is likely to be, worst first
const getSlots = async () => {
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[g.get("season")], [g.get("season"), "Z"]],
	);
	const ordered = orderBy(
		teamSeasons.map((ts) => ({ tid: ts.tid, winp: helpers.calcWinp(ts) })),
		["winp", "tid"],
	);
	return new Map(ordered.map(({ tid }, i) => [tid, i + 1]));
};

export const loadPickPositions = async () => {
	const positions = new Map<number, number[]>();
	const perRound = g.get("numActiveTeams");
	const slots = await getSlots();
	for (const dp of await getOrder()) {
		const slot = dp.pick > 0 ? dp.pick : slots.get(dp.originalTid);
		if (slot !== undefined) {
			const taken = positions.get(dp.tid) ?? [];
			taken.push((dp.round - 1) * perRound + slot);
			positions.set(dp.tid, taken);
		}
	}
	return positions;
};

export const aroundPicks = <T extends Candidate>(
	candidates: T[],
	picks: readonly number[] = [],
) =>
	candidates.filter((_, i) =>
		picks.some((pick) => Math.abs(i + 1 - pick) <= AI_DRAFT_HALF_WINDOW),
	);

// How unsure the team still is about the player, which depends on what its scouts have seen and not on what he is
const getUncertainty = (p: Player, tid: number, level: number) =>
	Math.sqrt(skillVariance(getSdContext(p, tid, level, "ai")));

type Scored = { pid: number; score: number };

const isBetter = (a: Scored, b: Scored) =>
	a.score > b.score || (a.score === b.score && a.pid < b.pid);

const insertBest = (best: Scored[], entry: Scored, count: number) => {
	const at = best.findIndex((other) => isBetter(entry, other));
	best.splice(at === -1 ? best.length : at, 0, entry);
	best.length = Math.min(best.length, count);
};

const byCap = (a: Capped, b: Capped) => b.cap - a.cap || a.pid - b.pid;

// Reports, days with a player and a bigger budget only add precision, so no team is more unsure of a player than one that has none of them and the smallest budget of the teams choosing. Its uncertainty is worked out once for a player and not once for every team.
const getCaps = (candidates: Candidate[], level: number): Capped[] =>
	candidates.map((candidate) => ({
		...candidate,
		cap: candidate.value * getUncertainty(candidate.p, NO_KNOWLEDGE_TID, level),
	}));

const getLowestLevel = (tids: number[]) =>
	tids
		.map(getScoutingLevel)
		.reduce((lowest, level) =>
			levelToEffect(level) < levelToEffect(lowest) ? level : lowest,
		);

// Candidates come biggest cap first, so once a cap is under the worst score kept, nothing after it can get in
const chooseBest = (
	candidates: readonly Capped[],
	tid: number,
	count: number,
) => {
	const level = getScoutingLevel(tid);
	const best: Scored[] = [];
	for (const { p, pid, value, cap } of candidates) {
		const worst = best[count - 1];
		if (worst !== undefined && cap < worst.score) {
			break;
		}
		if (p.tid !== tid) {
			const scored = { pid, score: value * getUncertainty(p, tid, level) };
			insertBest(best, scored, count);
		}
	}
	return best.map(({ pid }) => pid);
};

// Every team chooses from what was known before the week, so the order of teams does not matter
export const getSpending = async (phase: Phase, tids: number[]) => {
	if (tids.length === 0) {
		return [];
	}
	const pool = await loadPool(phase);
	const picks = pool.aroundPicks ? await loadPickPositions() : undefined;
	const capped = getCaps(pool.candidates, getLowestLevel(tids));
	const shared = capped.toSorted(byCap);
	return tids.map((tid): Spending => {
		const candidates = picks
			? aroundPicks(capped, picks.get(tid)).toSorted(byCap)
			: shared;
		const count = getReportsPerWeek(getScoutingLevel(tid));
		return { tid, pids: chooseBest(candidates, tid, count) };
	});
};
