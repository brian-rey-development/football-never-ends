import { clamp } from "@fne/kernel";
import type {
	Executive,
	ExecutiveMemory,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import type { TradeEventTeams } from "../../../../common/types/events.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { userControlsTeam } from "../../../util/userControlsTeam.ts";
import {
	recordMemory,
	removeTradeMemory,
	type MemoryClock,
} from "../kernel/memory.ts";
import {
	teamFacts,
	tradeFacts,
	type PlayerName,
	type TradeAsset,
} from "./facts.ts";
import { safely } from "./safely.ts";
import { speak } from "./speak.ts";
import { clearEvidenceCaches } from "../gm/evidence/clear.ts";
import {
	currentGms,
	gmForTid,
	markNow,
	updateExecutive,
} from "../kernel/store.ts";
import { loadTeamContext, type TeamContext } from "./teamContext.ts";
import { setWatch } from "./watch.ts";
import {
	DV_FOR_FULL_VALENCE,
	INJURY_WATCH_WEEKS,
	TRADE_BASE_INTENSITY,
	TRADE_VALENCE_INTENSITY,
} from "./tuning.ts";

type TradeEvent = TradeEventTeams[number]["assets"][number];

export type TradeInput = {
	eid: number;
	tids: [number, number];
	teams: TradeEventTeams;
	dv?: number;
};

export const tradeMemory = (i: {
	dv: number;
	received: number[];
	receivedPicks: number[];
	sent: { pid: number; ovr: number }[];
	eid: number;
	clock: MemoryClock;
}): ExecutiveMemory => {
	const valence = clamp(i.dv / DV_FOR_FULL_VALENCE, -1, 1);
	return {
		kind: "trade",
		season: i.clock.season,
		week: i.clock.week,
		intensity:
			TRADE_BASE_INTENSITY + TRADE_VALENCE_INTENSITY * Math.abs(valence),
		valence,
		pids: i.received,
		dpids: i.receivedPicks,
		eventEid: i.eid,
		follow: { weeksLeft: INJURY_WATCH_WEEKS, sent: i.sent },
	};
};

const pidOf = (asset: TradeEvent) => ("pid" in asset ? asset.pid : undefined);

const toAsset = async (asset: TradeEvent): Promise<TradeAsset | undefined> => {
	if ("dpid" in asset) {
		return { kind: "pick", round: asset.round, season: asset.season };
	}
	const p = await idb.cache.players.get(asset.pid);
	const rating = p?.ratings.at(-1);
	if (p === undefined || rating === undefined) {
		return undefined;
	}
	return {
		kind: "player",
		name: { first: p.firstName, last: p.lastName },
		pos: rating.pos,
		age: g.get("season") - p.born.year,
		value: p.value,
	};
};

const toAssets = async (assets: readonly TradeEvent[]) =>
	(await Promise.all(assets.map(toAsset))).filter(
		(asset): asset is TradeAsset => asset !== undefined,
	);

const sentPlayers = async (assets: readonly TradeEvent[]) => {
	const sent: { pid: number; ovr: number }[] = [];
	for (const asset of assets) {
		const pid = pidOf(asset);
		const rating =
			pid === undefined
				? undefined
				: (await idb.cache.players.get(pid))?.ratings.at(-1);
		if (pid !== undefined && rating !== undefined) {
			sent.push({ pid, ovr: rating.ovr });
		}
	}
	return sent;
};

const numbers = (values: readonly (number | undefined)[]) =>
	values.filter((value): value is number => value !== undefined);

const picksIn = (assets: readonly TradeEvent[]) =>
	numbers(assets.map((asset) => ("dpid" in asset ? asset.dpid : undefined)));

const rememberTrade = async (
	gm: Executive,
	i: TradeInput,
	side: 0 | 1,
	ctx: TeamContext,
) => {
	const received = i.teams[side].assets;
	const clock = { season: ctx.season, week: ctx.week };
	const memory = tradeMemory({
		dv: i.dv!,
		received: numbers(received.map(pidOf)),
		receivedPicks: picksIn(received),
		sent: await sentPlayers(i.teams[side === 0 ? 1 : 0].assets),
		eid: i.eid,
		clock,
	});
	await updateExecutive(gm.eid, (row) => ({
		...row,
		memories: recordMemory(row.memories, memory, clock),
	}));
	setWatch(true);
};

const partnerName = (gm: Executive | undefined): PlayerName | undefined =>
	gm === undefined
		? undefined
		: { firstName: gm.firstName, lastName: gm.lastName };

const tradeQuoteFacts = async (
	i: TradeInput,
	side: 0 | 1,
	ctx: TeamContext,
	partnerGm: Executive | undefined,
) => {
	const other = side === 0 ? 1 : 0;
	const partner = await idb.cache.teams.get(i.tids[other]);
	const gmName = partnerName(partnerGm);
	return {
		...teamFacts(ctx),
		...tradeFacts({
			received: await toAssets(i.teams[side].assets),
			sent: await toAssets(i.teams[other].assets),
			partnerRegion: partner?.region ?? "",
			...(gmName === undefined ? {} : { partnerGm: gmName }),
		}),
	};
};

const speakAboutTrade = async (
	gm: Executive,
	i: TradeInput,
	side: 0 | 1,
	ctx: TeamContext,
	partnerGm: Executive | undefined,
) =>
	speak({
		eid: gm.eid,
		occasion: "tradeCompleted",
		facts: await tradeQuoteFacts(i, side, ctx, partnerGm),
		salt: [ctx.season, i.eid],
		week: ctx.week,
		eventEid: i.eid,
		...(userControlsTeam(i.tids[side === 0 ? 1 : 0])
			? { toward: "user" as const }
			: {}),
	});

const tradeSide = async (
	gms: readonly Executive[],
	at: TenureMark,
	i: TradeInput,
	side: 0 | 1,
) => {
	const gm = gmForTid(gms, i.tids[side], at);
	const other = side === 0 ? 1 : 0;
	const ctx = await loadTeamContext(i.tids[side]);
	if (gm === undefined || ctx === undefined) {
		return;
	}
	if (i.dv !== undefined && userControlsTeam(i.tids[other])) {
		await rememberTrade(gm, i, side, ctx);
	}
	await speakAboutTrade(gm, i, side, ctx, gmForTid(gms, i.tids[other], at));
};

export const onTradeCompleted = async (i: TradeInput) => {
	const gms = await currentGms();
	const at = await markNow(i.eid);
	for (const side of [0, 1] as const) {
		await safely("trade side", () => tradeSide(gms, at, i, side));
	}
};

const touches = (gm: Executive, eid: number) =>
	gm.quotes.some((q) => q.eventEid === eid) ||
	gm.memories.some((m) => m.kind === "trade" && m.eventEid === eid);

const forgetTradeFor = (gm: Executive, eid: number) =>
	updateExecutive(gm.eid, (row) => ({
		...row,
		memories: removeTradeMemory(row.memories, eid),
		quotes: row.quotes.filter((q) => q.eventEid !== eid),
	}));

// The event is deleted right after this returns, so the evidence caches are
// cleared last, in case a view cached the trade while the rows above were written
export const onTradeUndone = async (eid: number) => {
	try {
		const gms = (await idb.cache.executives.getAll()).filter((gm) =>
			touches(gm, eid),
		);
		for (const gm of gms) {
			await forgetTradeFor(gm, eid);
		}
	} finally {
		clearEvidenceCaches();
	}
};
