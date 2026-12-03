import { DEFAULT_LEVEL } from "@fne/football";
import { PUBLIC_TID } from "@fne/football/scouting";
import { estimateRatings } from "../scouting/estimate/liveEstimator.ts";
import type {
	BoardEntry,
	MockPick,
	MockRun,
} from "../../../common/draftBoard.ts";
import { choice } from "../../../common/random.ts";
import type { DraftPick } from "../../../common/types/draft.ts";
import type { Player } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { getConsensusValue } from "../player/teamPerception.ts";
import { loadBoardClass } from "./boardClass.ts";
import { getTeamOvrDiffs, type Perceived } from "./runPicks.ts";
import { formatAll } from "../player/format/index.ts";
import ovr from "../team/ovr.ts";

type MockSlotInput = {
	round: number;
	pick: number;
	tid: number;
	originalTid: number;
};

// The same pull toward need and value that AI teams use on draft day
const NEED_EXPONENT = 40;
const VALUE_WEIGHT = 0.05;
// AI picks rarely reach past this far down the public board, so the rest is not scored
const POOL_MARGIN = 1.5;
const POOL_EXTRA = 32;

// What the public believes, so a mock never shows what AI teams' own scouts know
const publicPerception = () => {
	const cache = new Map<number, Perceived>();
	return (p: Player): Perceived => {
		const known = cache.get(p.pid);
		if (known) {
			return known;
		}
		const e = estimateRatings(p, last(p.ratings), PUBLIC_TID, DEFAULT_LEVEL, {
			ovrs: true,
			intervals: false,
			purpose: "ai",
		});
		const perceived = { ovr: e.ovr, ovrs: e.ovrs, value: getConsensusValue(p) };
		cache.set(p.pid, perceived);
		return perceived;
	};
};

type Pick = {
	slot: MockSlotInput;
	pool: Player[];
	roster: Player[];
	perceive: (p: Player) => Perceived;
};

const aiPick = ({ pool, roster, perceive }: Pick) => {
	const diffs = getTeamOvrDiffs(roster, pool, perceive);
	return choice(pool, (p, i) => {
		const value = perceive(p).value;
		return (diffs[i]! + VALUE_WEIGHT * value) ** NEED_EXPONENT;
	});
};

// The user's pick is the highest of his board still there, or the public's best when his board has run out
const boardPick = (pool: Player[], board: BoardEntry[]) => {
	const left = new Map(pool.map((p) => [p.pid, p]));
	const top = board.find((entry) => left.has(entry.pid));
	return top ? left.get(top.pid) : undefined;
};

type MockInput = {
	slots: MockSlotInput[];
	pool: Player[];
	rosters: Map<number, Player[]>;
	board: BoardEntry[];
	userTids: number[];
	perceive: (p: Player) => Perceived;
};

const pickAll = (input: MockInput): MockPick[] => {
	const depth = Math.ceil(input.slots.length * POOL_MARGIN) + POOL_EXTRA;
	let pool = input.pool.slice(0, depth);
	const picks: MockPick[] = [];
	for (const slot of input.slots) {
		if (pool.length === 0) {
			break;
		}
		const roster = input.rosters.get(slot.tid) ?? [];
		const mine = input.userTids.includes(slot.tid);
		const fromBoard = mine ? boardPick(pool, input.board) : undefined;
		const p =
			fromBoard ?? aiPick({ slot, pool, roster, perceive: input.perceive });
		picks.push({ ...slot, pid: p.pid, fromBoard: fromBoard !== undefined });
		input.rosters.set(slot.tid, [...roster, p]);
		pool = pool.filter((other) => other !== p);
	}
	return picks;
};

const winShare = (won: number, lost: number, tied: number) =>
	(won + tied / 2) / Math.max(1, won + lost + tied);

const sharesOf = async (season: number) => {
	const seasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[season], [season, "Z"]],
	);
	const played = seasons.some((ts) => ts.won + ts.lost + (ts.tied ?? 0) > 0);
	return played
		? new Map(
				seasons.map((ts) => [ts.tid, winShare(ts.won, ts.lost, ts.tied ?? 0)]),
			)
		: undefined;
};

const STRENGTH_SCALE = 100;

// A league's first preseason has no record at all, so roster strength stands in for it, as the public would rate the teams
const strengthShares = async () => {
	const teams = await idb.cache.teams.getAll();
	const shares = new Map<number, number>();
	for (const t of teams) {
		const roster = await idb.cache.players.indexGetAll("playersByTid", t.tid);
		const players = await formatAll(roster, {
			attrs: ["injury"],
			ratings: ["ovr", "ovrs", "pos"],
			season: g.get("season"),
			fuzz: true,
		});
		shares.set(t.tid, ovr(players) / STRENGTH_SCALE);
	}
	return shares;
};

// Worst record first, as the draft order will be once the season ends. Before any game this season, last season's record stands in
const standingsOrder = async () => {
	const season = g.get("season");
	const share =
		(await sharesOf(season)) ??
		(await sharesOf(season - 1)) ??
		(await strengthShares());
	return (tid: number) => share.get(tid) ?? 0;
};

export const projectOrder = async (draftYear: number) => {
	const picks: DraftPick[] = await idb.cache.draftPicks.indexGetAll(
		"draftPicksBySeason",
		draftYear,
	);
	const projected = picks.some((dp) => dp.pick <= 0);
	const share = await standingsOrder();
	const rankOf = (dp: DraftPick) =>
		projected ? share(dp.originalTid) * 1000 + dp.originalTid : dp.pick;
	const slots = picks
		.toSorted((a, b) => a.round - b.round || rankOf(a) - rankOf(b))
		.map((dp, i, all) => ({
			round: dp.round,
			pick: projected
				? all.filter((o) => o.round === dp.round).indexOf(dp) + 1
				: dp.pick,
			tid: dp.tid,
			originalTid: dp.originalTid,
		}));
	return { slots, projected };
};

const loadRosters = async (tids: number[]) => {
	const rosters = new Map<number, Player[]>();
	for (const tid of new Set(tids)) {
		rosters.set(tid, await idb.cache.players.indexGetAll("playersByTid", tid));
	}
	return rosters;
};

export const runMockDraft = async (
	draftYear: number,
	board: BoardEntry[],
): Promise<MockRun> => {
	const { available, drafted } = await loadBoardClass(draftYear);
	const { slots, projected } = await projectOrder(draftYear);
	const picks = pickAll({
		slots,
		pool: available,
		rosters: await loadRosters(slots.map((slot) => slot.tid)),
		board,
		userTids: g.get("userTids"),
		perceive: publicPerception(),
	});
	return {
		season: g.get("season"),
		phase: g.get("phase"),
		drafted: drafted.length,
		projectedOrder: projected,
		picks,
	};
};
