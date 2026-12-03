import type {
	FootballTrade,
	FootballTradingBlock,
	TradeGm,
	TradePlayer,
} from "@fne/football";
import { currentGms } from "../core/executive/gm/index.ts";
import type { Player } from "../../common/types/player.ts";
import type { TradeTeam } from "../../common/types/trade.ts";
import { getContractSummary } from "../core/contract/index.ts";
import isUntradable from "../core/trade/isUntradable.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import {
	estimateOf,
	injuryOf,
	loadScouting,
	recordOf,
	userPositions,
} from "./footballMarket/index.ts";

type Side = Pick<TradeTeam, "pids" | "pidsExcluded">;

const NOTHING_PICKED: Side = { pids: [], pidsExcluded: [] };

const tradeRow = (p: Player, side: Side): TradePlayer => {
	const { pos, ovr, pot } = estimateOf(p);
	const contract = getContractSummary(p);
	const blocked = isUntradable(p);
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos,
		jerseyNumber: p.jerseyNumber,
		imgURL: p.imgURL || undefined,
		face: p.imgURL ? undefined : p.face,
		age: g.get("season") - p.born.year,
		ovr,
		pot,
		injury: injuryOf(p),
		watch: (p.watch ?? 0) > 0,
		...recordOf(p),
		amount: contract?.amount ?? 0,
		exp: contract?.exp ?? g.get("season"),
		untradable: blocked.untradable ? blocked.untradableMsg : undefined,
		included: side.pids.includes(p.pid),
		excluded: side.pidsExcluded.includes(p.pid),
	};
};

const gmOf = async (tid: number): Promise<TradeGm | undefined> => {
	const found = (await currentGms()).find((gm) => gm.tid === tid)?.executive;
	return found
		? {
				eid: found.eid,
				firstName: found.firstName,
				lastName: found.lastName,
				gender: found.gender,
			}
		: undefined;
};

// Both rosters as the user's scouts see them, so every player in a deal carries a range instead of a single rating
export const getFootballTrade = async (
	userRoster: Player[],
	otherRoster: Player[],
	teams: [TradeTeam, TradeTeam],
): Promise<FootballTrade> => {
	await loadScouting();
	return {
		user: userRoster.map((p) => tradeRow(p, teams[0])),
		other: otherRoster.map((p) => tradeRow(p, teams[1])),
		positions: await userPositions(),
		otherGm: await gmOf(teams[1].tid),
	};
};

// The block's selection lives in the page until offers are asked for, so every row starts unpicked
export const getFootballTradingBlock = async (
	roster: Player[],
): Promise<FootballTradingBlock> => {
	await loadScouting();
	return {
		players: roster.map((p) => tradeRow(p, NOTHING_PICKED)),
		positions: await userPositions(),
	};
};

// The user's whole roster as the scouts rate it, so an offer can be weighed against who plays at each position today
export const getUserRoster = async () => {
	await loadScouting();
	const roster = await idb.cache.players.indexGetAll(
		"playersByTid",
		g.get("userTid"),
	);
	return roster.map((p) => {
		const { pos, ovr } = estimateOf(p);
		return { pid: p.pid, pos, ovr: ovr.est, range: [ovr.lo, ovr.hi] as const };
	});
};
