import { PHASE } from "../../common/constants.ts";
import type {
	BoardProspect,
	BoardStage,
	DraftBoard,
	DraftBoardView,
	MockRun,
	MockView,
	RankedProspect,
} from "../../common/draftBoard.ts";
import type { CollegeTeam } from "@fne/college";
import type { Player } from "../../common/types/player.ts";
import college from "../core/college/index.ts";
import {
	boardDraftYear,
	loadBoardClass,
	type BoardClass,
} from "../core/draft/boardClass.ts";
import { projectOrder } from "../core/draft/mockDraft.ts";
import { idb } from "../db/idb.ts";
import { rosterNeeds } from "@fne/football";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";
import { roundOf } from "./collegeDraftClass.ts";
import {
	estimateOf,
	loadScouting,
	userPositions,
} from "./footballMarket/index.ts";

const DEFAULT_TIERS = 3;
// How many of the user's board a mock pick lists as still there
const ALSO_THERE = 3;

// Tiers start unnamed, and the screen shows a numbered default until the user names one
const emptyBoard = (draftYear: number): DraftBoard => ({
	draftYear,
	tiers: Array.from({ length: DEFAULT_TIERS }, (_, id) => ({ id, name: "" })),
	entries: [],
});

export const getBoard = async (draftYear: number) =>
	(await idb.cache.draftBoards.get(draftYear)) ?? emptyBoard(draftYear);

const collegeOf = (p: Player, teams: Map<number, CollegeTeam>) => {
	const team = teams.get(p.collegeCareer?.ctid ?? -1);
	return {
		college: team?.name ?? (p.college || undefined),
		collegeAbbrev: team?.abbrev,
	};
};

type Sources = { teams: Map<number, CollegeTeam> };

const prospectOf = (
	p: Player,
	publicRank: number,
	{ teams }: Sources,
): BoardProspect => {
	const { pos, ovr, pot } = estimateOf(p);
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos,
		age: g.get("season") - p.born.year,
		...collegeOf(p, teams),
		publicRank,
		round: roundOf(publicRank),
		ovr,
		pot,
		watch: (p.watch ?? 0) > 0,
		note: p.note,
		drafted:
			p.tid >= 0
				? { tid: p.tid, round: p.draft.round, pick: p.draft.pick }
				: undefined,
	};
};

const prospectsOf = async (cls: BoardClass) => {
	await loadScouting();
	const teams = await college.service.getTeams();
	const sources = { teams: new Map(teams.map((t) => [t.ctid, t])) };
	const unknownRank = cls.available.length + 1;
	return new Map(
		[
			...cls.available.map((p, i) => prospectOf(p, i + 1, sources)),
			...cls.drafted.map((p) => prospectOf(p, unknownRank, sources)),
		].map((prospect) => [prospect.pid, prospect]),
	);
};

type Prospects = Map<number, BoardProspect>;

const rankedOf = (board: DraftBoard, prospects: Prospects): RankedProspect[] =>
	board.entries
		.flatMap((entry) => {
			const prospect = prospects.get(entry.pid);
			return prospect ? [{ ...entry, prospect, rank: 0 }] : [];
		})
		.map((row, i) => ({ ...row, rank: i + 1 }));

const isStale = (mock: MockRun, drafted: number) =>
	mock.season !== g.get("season") ||
	mock.phase !== g.get("phase") ||
	mock.drafted !== drafted;

const alsoThere = (
	taken: Set<number>,
	ranked: RankedProspect[],
): BoardProspect[] =>
	ranked
		.filter((row) => !taken.has(row.pid) && row.prospect.drafted === undefined)
		.slice(0, ALSO_THERE)
		.map((row) => row.prospect);

const mockOf = (
	mock: MockRun,
	prospects: Prospects,
	ranked: RankedProspect[],
	drafted: number,
): MockView => {
	const userTids = g.get("userTids");
	const rankOf = new Map(ranked.map((row) => [row.pid, row.rank]));
	const taken = new Set<number>();
	const slots = mock.picks.flatMap((pick) => {
		const prospect = prospects.get(pick.pid);
		const mine = userTids.includes(pick.tid);
		taken.add(pick.pid);
		const there = mine ? alsoThere(taken, ranked) : [];
		const boardRank = rankOf.get(pick.pid);
		return prospect
			? [{ ...pick, mine, prospect, boardRank, alsoThere: there }]
			: [];
	});
	return {
		stale: isStale(mock, drafted),
		projectedOrder: mock.projectedOrder,
		slots,
	};
};

const unrankedOf = (prospects: Prospects, ranked: RankedProspect[]) => {
	const onBoard = new Set(ranked.map((row) => row.pid));
	return [...prospects.values()].filter(
		(p) => !onBoard.has(p.pid) && p.drafted === undefined,
	);
};

const userSlotsOf = async (draftYear: number) => {
	const { slots, projected } = await projectOrder(draftYear);
	const userTids = g.get("userTids");
	return slots
		.filter((slot) => userTids.includes(slot.tid))
		.map(({ round, pick, originalTid }) => ({
			round,
			pick,
			projected,
			originalTid,
		}));
};

const PRE_DRAFT_PHASES: number[] = [PHASE.PLAYOFFS, PHASE.DRAFT_LOTTERY];

const stageOf = (): BoardStage => {
	const phase = g.get("phase");
	if (phase === PHASE.DRAFT) {
		return "draft";
	}
	return PRE_DRAFT_PHASES.includes(phase) ? "preDraft" : "college";
};

export const loadDraftBoard = async (): Promise<DraftBoardView> => {
	const draftYear = boardDraftYear();
	const cls = await loadBoardClass(draftYear);
	const prospects = await prospectsOf(cls);
	const board = await getBoard(draftYear);
	const ranked = rankedOf(board, prospects);
	const unranked = unrankedOf(prospects, ranked);
	const roster = await userPositions();
	return {
		draftYear,
		inCollege: cls.inCollege,
		building: cls.inCollege && cls.available.length === 0,
		tiers: board.tiers,
		ranked,
		unranked,
		positions: [...new Set([...prospects.values()].map((p) => p.pos))].sort(),
		references: Object.fromEntries(
			roster.map((slot) => [slot.pos, slot.starterOvr]),
		),
		needs: rosterNeeds(roster),
		userSlots: await userSlotsOf(draftYear),
		stage: stageOf(),
		mock: board.mock
			? mockOf(board.mock, prospects, ranked, cls.drafted.length)
			: undefined,
	};
};

export default defineView({
	id: "draftBoard",
	load: ({ updateEvents }) =>
		updateEvents.has("firstRun") ||
		updateEvents.has("draftBoard") ||
		updateEvents.has("playerMovement") ||
		updateEvents.has("notes") ||
		updateEvents.has("watchList") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("newPhase") ||
		updateEvents.has("collegeWorld") ||
		updateEvents.has("scoutingReport")
			? loadDraftBoard()
			: undefined,
});
