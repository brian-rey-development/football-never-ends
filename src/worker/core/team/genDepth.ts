import { clamp, last } from "@fne/kernel";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { POSITIONS, type Depth, type Position } from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import { ATTRIBUTE_CENTER, ATTRIBUTE_SPREAD } from "../executive/index.ts";
import { loadStaffContext, talentErrorOf } from "../executive/coach/index.ts";
import { formatAll } from "../player/format/index.ts";

// Either from player.formatAll, or from the ratings of a Player
type PlayerForDepth = {
	pid: number;
	age?: number;
	misjudged?: number;
	ratings: {
		pos: string;
		ovrs: Record<Position, number>;
	};
};

// One standard deviation of coach youth moves a player of 22 or younger, or 32 or older, by one ovr point, so it only settles near ties
const YOUTH_WEIGHT = 1;
const YOUTH_PIVOT_AGE = 27;
const YOUTH_AGE_RANGE = 5;

const score = (p: PlayerForDepth, pos: Position, youth = ATTRIBUTE_CENTER) => {
	let tempScore = p.ratings.ovrs[pos] + (p.misjudged ?? 0);

	if (p.ratings.pos === pos) {
		tempScore += 15;
	}

	if (youth !== ATTRIBUTE_CENTER && p.age !== undefined) {
		const ageEdge = clamp((YOUTH_PIVOT_AGE - p.age) / YOUTH_AGE_RANGE, -1, 1);
		tempScore +=
			YOUTH_WEIGHT * ((youth - ATTRIBUTE_CENTER) / ATTRIBUTE_SPREAD) * ageEdge;
	}

	return tempScore;
};

const NO_COACH = { youth: ATTRIBUTE_CENTER, errorOf: undefined };

// An exhibition game has no league cache and so no head coach
const coachView = async (tid: number | undefined) => {
	if (tid === undefined || tid < 0 || local.exhibitionGamePlayers) {
		return NO_COACH;
	}
	const staff = (await loadStaffContext()).forTeam(tid);
	return { youth: staff.coachTraits.youth, errorOf: talentErrorOf(staff) };
};

// Added once per player, so every comparison of a sort reads the same judgment
const misjudge = (
	players: PlayerForDepth[],
	errorOf: ((pid: number) => number) | undefined,
) =>
	errorOf ? players.map((p) => ({ ...p, misjudged: errorOf(p.pid) })) : players;

const emptyDepth = (): Depth => ({
	QB: [],
	RB: [],
	WR: [],
	TE: [],
	OL: [],
	DL: [],
	LB: [],
	CB: [],
	S: [],
	K: [],
	P: [],
	KR: [],
	PR: [],
});

const isPosition = (key: string): key is Position =>
	POSITIONS.includes(key as Position);

// A full sort replaces the list of every position, so copying those lists first is wasted work, and it was most of the cost of sorting a roster. Anything else the depth chart holds is copied as before.
const copyKept = (initialDepth: Depth, replacesAll: boolean): Depth => {
	if (!replacesAll) {
		return helpers.deepCopy(initialDepth);
	}
	const depth: Record<string, unknown> = {};
	for (const key in initialDepth) {
		depth[key] = isPosition(key)
			? []
			: helpers.deepCopy((initialDepth as Record<string, unknown>)[key]);
	}
	return depth as Depth;
};

const formatExhibitionPlayers = (playersRaw: Player[]): PlayerForDepth[] =>
	playersRaw.map((p) => {
		const ratings = last(p.ratings);
		return {
			pid: p.pid,
			ratings: {
				pos: ratings.pos,
				ovrs: ratings.ovrs as Record<Position, number>,
			},
		};
	});

const formatLeaguePlayers = (
	playersRaw: Player[],
	withAge: boolean,
	tid: number | undefined,
): Promise<PlayerForDepth[]> =>
	formatAll(playersRaw, {
		attrs: withAge ? ["pid", "age"] : ["pid"],
		ratings: ["pos", "ovrs"],
		season: g.get("season"),
		fuzz: true,
		perspectiveTid: tid,
	});

const findInsertIndex = (
	order: number[],
	players: PlayerForDepth[],
	pScore: number,
	pos: Position,
	youth: number,
) => {
	const index = order.findIndex((pid) => {
		const p2 = players.find((p3) => p3.pid === pid);
		return !p2 || pScore > score(p2, pos, youth);
	});
	return index === -1 ? order.length : index;
};

// Identify players not currently in the depth chart, and add them to the depth chart above any player worse
// than them without otherwise disturbing the order of the depth chart. This is useful for adding free agents to
// the user's team - start them if they're better, but otherwise don't fuck with the user's depth chart.
const addNewPlayersToDepth = (
	depth: Depth,
	players: PlayerForDepth[],
	pos: Position,
	youth: number,
) => {
	const playersNotInDepth = players.filter((p) => !depth[pos].includes(p.pid));

	for (const p of playersNotInDepth) {
		const pScore = score(p, pos, youth);
		const index = findInsertIndex(depth[pos], players, pScore, pos, youth);
		depth[pos].splice(index, 0, p.pid);
	}
};

// Sort everything from scratch
const sortDepthFromScratch = (
	depth: Depth,
	players: PlayerForDepth[],
	pos: Position,
	youth: number,
) => {
	players.sort((a, b) => {
		const diff = score(b, pos, youth) - score(a, pos, youth);
		if (diff === 0) {
			// Deterministic order
			return b.pid - a.pid;
		}
		return diff;
	});
	depth[pos] = players.map((p) => p.pid);
};

// Can't use player.formatAll in exhibition game, and also want to ignore fuzz, so just keep these two code paths
const loadPlayersForDepth = (
	playersRaw: Player[],
	withAge: boolean,
	tid: number | undefined,
) =>
	local.exhibitionGamePlayers
		? formatExhibitionPlayers(playersRaw)
		: formatLeaguePlayers(playersRaw, withAge, tid);

const genDepth = async (
	playersRaw: Player[],
	initialDepth: Depth = emptyDepth(),
	onlyNewPlayers?: boolean,
	pos?: Position,
	// Team whose scouting estimates the ratings are read through. Defaults to the user's team.
	tid?: number,
) => {
	const depth = copyKept(initialDepth, !onlyNewPlayers && pos === undefined);
	const { youth, errorOf } = await coachView(tid);
	const withAge = youth !== ATTRIBUTE_CENTER;
	const loaded = await loadPlayersForDepth(playersRaw, withAge, tid);
	const players = misjudge(loaded, errorOf);
	const update = onlyNewPlayers ? addNewPlayersToDepth : sortDepthFromScratch;

	for (const pos2 of pos ? [pos] : POSITIONS) {
		update(depth, players, pos2, youth);
	}

	return depth;
};

export default genDepth;
