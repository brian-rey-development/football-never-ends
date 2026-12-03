import { PHASE } from "../../../../../common/constants.ts";
import {
	getContractExp,
	getCurrentContract,
	getNearestContractAmount,
} from "../../../../../common/contracts.ts";
import type {
	EventBBGM,
	TradeEventTeams,
} from "../../../../../common/types/events.ts";
import type {
	ExecutiveTenure,
	TenureMark,
} from "../../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../../common/types/phase.ts";
import type { Player } from "../../../../../common/types/player.ts";
import { seasonsInCharge, tenureCovers } from "../../kernel/tenure.ts";
import {
	signingPhase,
	toDraftPick,
	toReSign,
	toSigning,
} from "./eventFacts.ts";
import type { PlayerFacts } from "./playerFacts.ts";
import type {
	EvidenceAsset,
	EvidenceInput,
	EvidencePlayer,
	EvidenceTrade,
} from "../../../../../common/executiveEvidenceTypes.ts";

export type EvidenceSource = {
	// The GM's tenures on this team only
	tenures: readonly ExecutiveTenure[];
	tid: number;
	season: number;
	phase: Phase;
	payrollSeason: number;
	salaryCap: number;
	events: readonly EventBBGM[];
	players: ReadonlyMap<number, PlayerFacts>;
	roster: readonly Player[];
};

type RawAsset = TradeEventTeams[number]["assets"][number];

const ARRIVAL_TYPES = new Set(["draft", "trade", "freeAgent"]);

const markOf = (
	season: number,
	phase: Phase,
	eventEid: number | undefined,
): TenureMark =>
	eventEid === undefined ? { season, phase } : { season, phase, eventEid };

// A draft event has no phase of its own. It is dated PHASE.DRAFT, which only
// matters against marks that lack a cursor, since an expansion or fantasy draft
// is dated by its eid like everything else.
export const eventMark = (event: EventBBGM): TenureMark | undefined => {
	if (event.type === "draft") {
		return markOf(event.season, PHASE.DRAFT, event.eid);
	}
	if (event.type === "freeAgent" || event.type === "reSigned") {
		return markOf(event.season, signingPhase(event), event.eid);
	}
	if (event.type === "trade" && event.phase !== undefined) {
		return markOf(event.season, event.phase, event.eid);
	}
};

const inTenure = (source: EvidenceSource, mark: TenureMark | undefined) =>
	mark !== undefined &&
	source.tenures.some((tenure) => tenureCovers(tenure, source.tid, mark));

const playerAsset = (
	raw: Extract<RawAsset, { pid: number }>,
	players: ReadonlyMap<number, PlayerFacts>,
): EvidenceAsset | undefined => {
	const p = players.get(raw.pid);
	if (!p) {
		return undefined;
	}
	const ratings = p.ratings[raw.ratingsIndex] ?? p.ratings.at(-1)!;
	return {
		kind: "player",
		pid: p.pid,
		age: ratings.season - p.born.year,
		pos: ratings.pos,
	};
};

const toAsset = (
	raw: RawAsset,
	event: EventBBGM,
	players: ReadonlyMap<number, PlayerFacts>,
): EvidenceAsset | undefined => {
	if ("pid" in raw) {
		return playerAsset(raw, players);
	}
	const season = typeof raw.season === "number" ? raw.season : event.season;
	return { kind: "pick", season, round: raw.round };
};

const toAssets = (
	raws: readonly RawAsset[],
	event: EventBBGM,
	players: ReadonlyMap<number, PlayerFacts>,
) => raws.flatMap((raw) => toAsset(raw, event, players) ?? []);

// event.teams[k].assets are what event.tids[k] received
const toTrade = (
	event: EventBBGM,
	source: EvidenceSource,
): EvidenceTrade | undefined => {
	if (event.type !== "trade" || !event.teams) {
		return undefined;
	}
	const side = event.tids.indexOf(source.tid);
	if (side === -1) {
		return undefined;
	}
	const { players } = source;
	return {
		season: event.season,
		received: toAssets(event.teams[side]!.assets, event, players),
		sent: toAssets(event.teams[1 - side]!.assets, event, players),
	};
};

// Draft transactions carry no event eid, so a pick is dated by its draft event
// when one survives and by the transaction's own phase when not. Expansion and
// fantasy picks only rank with the draft in that fallback.
const draftEventEids = (events: readonly EventBBGM[]) =>
	new Map(
		events.flatMap((event) =>
			event.type === "draft" && event.pids ? [[event.pids[0]!, event.eid]] : [],
		),
	);

const arrivalOf = (
	p: Player,
	source: EvidenceSource,
	draftEids: ReadonlyMap<number, number>,
) => {
	const arrival = p.transactions?.findLast((tx) => tx.tid === source.tid);
	if (!arrival || !ARRIVAL_TYPES.has(arrival.type)) {
		return "inherited";
	}
	const eid = "eid" in arrival ? arrival.eid : draftEids.get(p.pid);
	const mark = markOf(arrival.season, arrival.phase, eid);
	return inTenure(source, mark)
		? (arrival.type as "draft" | "trade" | "freeAgent")
		: "inherited";
};

const draftedPids = (
	events: readonly EventBBGM[],
	arrivals: ReadonlyMap<number, EvidencePlayer["arrival"]>,
	tid: number,
) => {
	const pids = new Set<number>();
	for (const event of events) {
		if (event.type === "draft" && event.tids?.[0] === tid && event.pids) {
			pids.add(event.pids[0]!);
		}
	}
	for (const [pid, arrival] of arrivals) {
		if (arrival === "draft") {
			pids.add(pid);
		}
	}
	return pids;
};

const contractOf = (p: Player, payrollSeason: number) => {
	const contract = getCurrentContract(p);
	return (
		contract && {
			amount: getNearestContractAmount(contract, payrollSeason),
			exp: getContractExp(contract),
		}
	);
};

const toRosterPlayer = (
	p: Player,
	arrival: EvidencePlayer["arrival"],
	source: EvidenceSource,
): EvidencePlayer | undefined => {
	const contract = contractOf(p, source.payrollSeason);
	return (
		contract && {
			pid: p.pid,
			pos: p.ratings.at(-1)!.pos,
			age: source.season - p.born.year,
			contract,
			arrival,
			draftedByGm: false,
		}
	);
};

// The events of the season about to start do not exist yet, so counting it
// whole would understate every rate by one season in the preseason.
const countTenureSeasons = (source: EvidenceSource) =>
	Math.max(
		1,
		seasonsInCharge(source.tenures, {
			season: source.season,
			phase: source.phase,
		}),
	);

const buildRoster = (
	source: EvidenceSource,
	arrivals: ReadonlyMap<number, EvidencePlayer["arrival"]>,
	drafted: ReadonlySet<number>,
) =>
	source.roster.flatMap((p) => {
		const entry = toRosterPlayer(p, arrivals.get(p.pid)!, source);
		return entry ? [{ ...entry, draftedByGm: drafted.has(p.pid) }] : [];
	});

const toFacts = (events: readonly EventBBGM[], source: EvidenceSource) => ({
	trades: events.flatMap((event) => toTrade(event, source) ?? []),
	signings: events.flatMap(
		(event) => toSigning(event, source.tid, source.players) ?? [],
	),
	draftPicks: events.flatMap(
		(event) => toDraftPick(event, source.tid, source.players) ?? [],
	),
	reSigns: events.flatMap((event) => toReSign(event, source.tid) ?? []),
});

export const buildEvidenceInput = (source: EvidenceSource): EvidenceInput => {
	const events = source.events.filter((event) =>
		inTenure(source, eventMark(event)),
	);
	const draftEids = draftEventEids(source.events);
	const arrivals = new Map(
		source.roster.map((p) => [p.pid, arrivalOf(p, source, draftEids)] as const),
	);
	const drafted = draftedPids(events, arrivals, source.tid);
	return {
		season: source.season,
		salaryCap: source.salaryCap,
		tenureSeasons: countTenureSeasons(source),
		draftedCount: drafted.size,
		...toFacts(events, source),
		roster: buildRoster(source, arrivals, drafted),
	};
};
