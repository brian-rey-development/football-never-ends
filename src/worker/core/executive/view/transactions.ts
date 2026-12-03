import { PHASE } from "../../../../common/constants.ts";
import type {
	EventBBGM,
	TradeEventTeams,
} from "../../../../common/types/events.ts";
import type { ExecutiveTenure } from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { eventMark } from "../gm/evidence/build.ts";
import type { PlayerFacts } from "../gm/evidence/playerFacts.ts";
import { tenureCovers } from "../kernel/tenure.ts";

type AssetLabel =
	| {
			kind: "player";
			pid: number;
			name: string;
			age: number | undefined;
			pos: string | undefined;
	  }
	| { kind: "pick"; season: number | string; round: number };

export type TransactionRow =
	| {
			kind: "trade";
			eid: number;
			season: number;
			phase: Phase;
			partnerTid: number;
			received: AssetLabel[];
			sent: AssetLabel[];
	  }
	| {
			kind: "signing";
			eid: number;
			season: number;
			phase: Phase;
			pid: number;
			name: string;
			pos: string;
			age: number;
			years: number;
			amount: number;
	  }
	| {
			kind: "draft";
			eid: number;
			season: number;
			pid: number;
			name: string;
			pos: string;
			round: number;
			pick: number;
	  };

type Players = ReadonlyMap<number, PlayerFacts>;
type RawAsset = TradeEventTeams[number]["assets"][number];
type TradeEvent = Extract<EventBBGM, { type: "trade" }>;
type SigningEvent = Extract<EventBBGM, { type: "freeAgent" | "reSigned" }>;

const nameOf = (p: PlayerFacts) => `${p.firstName} ${p.lastName}`;

const toLabel = (raw: RawAsset, players: Players): AssetLabel => {
	if (!("pid" in raw)) {
		return { kind: "pick", season: raw.season, round: raw.round };
	}
	const p = players.get(raw.pid);
	const ratings = p && (p.ratings[raw.ratingsIndex] ?? p.ratings.at(-1));
	return {
		kind: "player",
		pid: raw.pid,
		name: raw.name,
		age: p && ratings ? ratings.season - p.born.year : undefined,
		pos: ratings?.pos,
	};
};

const tradeRow = (
	event: TradeEvent,
	tid: number,
	players: Players,
): TransactionRow | undefined => {
	const side = event.tids.indexOf(tid);
	if (side === -1 || !event.teams || event.phase === undefined) {
		return undefined;
	}
	const labels = (assets: readonly RawAsset[]) =>
		assets.map((asset) => toLabel(asset, players));
	return {
		kind: "trade",
		eid: event.eid,
		season: event.season,
		phase: event.phase,
		partnerTid: event.tids[1 - side]!,
		received: labels(event.teams[side]!.assets),
		sent: labels(event.teams[1 - side]!.assets),
	};
};

// A contract signed after the playoffs starts next season, so exp counts one season fewer
const contractYears = (event: SigningEvent) =>
	Math.max(
		1,
		event.contract!.exp -
			event.season +
			(event.phase! > PHASE.PLAYOFFS ? 0 : 1),
	);

const signingRow = (
	event: SigningEvent,
	tid: number,
	players: Players,
): TransactionRow | undefined => {
	const p = players.get(event.pids[0]);
	if (event.tids[0] !== tid || !p || !event.contract || !event.phase) {
		return undefined;
	}
	const ratings =
		p.ratings.find((r) => r.season === event.season) ?? p.ratings.at(-1)!;
	return {
		kind: "signing",
		eid: event.eid,
		season: event.season,
		phase: event.phase,
		pid: p.pid,
		name: nameOf(p),
		pos: ratings.pos,
		age: event.season - p.born.year,
		years: contractYears(event),
		amount: event.contract.amount,
	};
};

const draftRow = (
	event: EventBBGM,
	tid: number,
	players: Players,
): TransactionRow | undefined => {
	const p =
		event.pids?.[0] === undefined ? undefined : players.get(event.pids[0]);
	if (event.tids?.[0] !== tid || !p) {
		return undefined;
	}
	return {
		kind: "draft",
		eid: event.eid,
		season: event.season,
		pid: p.pid,
		name: nameOf(p),
		pos: p.ratings[0]!.pos,
		round: p.draft.round,
		pick: p.draft.pick,
	};
};

const toRow = (event: EventBBGM, tid: number, players: Players) => {
	if (event.type === "trade") {
		return tradeRow(event, tid, players);
	}
	if (event.type === "freeAgent") {
		return signingRow(event, tid, players);
	}
	return event.type === "draft" ? draftRow(event, tid, players) : undefined;
};

export const transactionRows = (i: {
	tenures: readonly ExecutiveTenure[];
	tid: number;
	events: readonly EventBBGM[];
	players: Players;
	limit: number;
}): TransactionRow[] => {
	const tenures = i.tenures.filter((tenure) => tenure.tid === i.tid);
	const inTenure = (event: EventBBGM) => {
		const mark = eventMark(event);
		return mark && tenures.some((t) => tenureCovers(t, i.tid, mark));
	};
	return i.events
		.filter(inTenure)
		.flatMap((event) => toRow(event, i.tid, i.players) ?? [])
		.toSorted((a, b) => b.eid - a.eid)
		.slice(0, i.limit);
};
