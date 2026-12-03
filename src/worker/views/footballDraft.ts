import type {
	DraftClass,
	DraftProspect,
	DraftSlot,
	FootballDraft,
	FootballDraftScouting,
	ScoutingStatus,
} from "@fne/football";
import type { DraftPick } from "../../common/types/draft.ts";
import type { Player } from "../../common/types/player.ts";
import {
	estimateOf,
	injuryOf,
	loadScouting,
	userPositions,
} from "./footballMarket/index.ts";
import g from "../util/g.ts";
import { getBoard } from "./draftBoard.ts";
import college from "../core/college/index.ts";
import { getUserValue } from "../core/player/userValue.ts";
import { loadUserValueInputs } from "../core/player/userValue.ts";
import { getRequestStates } from "../core/scouting/summary.ts";

const prospectOf = (p: Player, index: number): DraftProspect => {
	const { pos, ovr, pot } = estimateOf(p);
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos,
		age: g.get("season") - p.born.year,
		rank: index + 1,
		ovr,
		pot,
		injury: injuryOf(p),
		watch: (p.watch ?? 0) > 0,
	};
};

const madeSlot = (p: Player): DraftSlot => {
	const { pos, ovr } = estimateOf(p);
	return {
		key: `pid-${p.pid}`,
		dpid: undefined,
		round: p.draft.round,
		pick: p.draft.pick,
		tid: p.draft.tid,
		originalTid: p.draft.originalTid,
		selection: { pid: p.pid, name: `${p.firstName} ${p.lastName}`, pos, ovr },
	};
};

const openSlot = (dp: DraftPick): DraftSlot => ({
	key: `dp-${dp.dpid}`,
	dpid: dp.dpid,
	round: dp.round,
	pick: dp.pick,
	tid: dp.tid,
	originalTid: dp.originalTid,
	selection: undefined,
});

// Ranks count only the players still there, so the top of the board is always 1
const boardRanksOf = async (prospects: Player[]) => {
	const available = new Set(prospects.map((p) => p.pid));
	const { entries } = await getBoard(g.get("season"));
	return Object.fromEntries(
		entries
			.filter((entry) => available.has(entry.pid))
			.map((entry, i) => [entry.pid, i + 1]),
	);
};

// Prospects arrive ranked by the user's own valuation, and the order lists the picks already made before the ones still to come
export const getFootballDraft = async ({
	prospects,
	drafted,
	picks,
}: {
	prospects: Player[];
	drafted: Player[];
	picks: DraftPick[];
}): Promise<FootballDraft> => {
	await loadScouting();
	return {
		prospects: prospects.map(prospectOf),
		order: [...drafted.map(madeSlot), ...picks.map(openSlot)],
		positions: await userPositions(),
		boardRanks: await boardRanksOf(prospects),
	};
};

const NO_STATUS: ScoutingStatus = {
	pending: false,
	reports: 0,
	block: undefined,
};

export const classOf = (
	players: Player[],
	season: number,
	states: Map<number, ScoutingStatus>,
): DraftClass => {
	const inClass = players.filter((p) => p.draft.year === season);
	const values = new Map(inClass.map((p) => [p.pid, getUserValue(p)]));
	const ranked = inClass.toSorted(
		(a, b) => (values.get(b.pid) ?? 0) - (values.get(a.pid) ?? 0),
	);
	return {
		season,
		prospects: ranked.map((p, i) => ({
			...prospectOf(p, i),
			scouting: states.get(p.pid) ?? NO_STATUS,
		})),
		inCollege: college.draft.classComesFromCollege(season),
	};
};

// Each future class ranked the way the user's draft board will rank it, with what a scouting report on each prospect would cost
export const getFootballScouting = async (
	players: Player[],
	seasons: number[],
): Promise<FootballDraftScouting> => {
	await loadScouting();
	await loadUserValueInputs();
	const { enabled, capacity, states } = await getRequestStates(players);
	return {
		classes: seasons.map((season) => classOf(players, season, states)),
		positions: await userPositions(),
		enabled,
		capacity,
	};
};
