import { PHASE } from "../../common/constants.ts";
import type { EventBBGM } from "../../common/types/events.ts";
import type { TradeSide } from "./runResult.ts";

export type TradeEvent = Extract<EventBBGM, { type: "trade" }>;

export const isTrade = (event: EventBBGM): event is TradeEvent =>
	event.type === "trade";

const VETERAN_AGE = 27;
const FIRST_ROUND = 1;

type LedgerPick = { originalTid: number; season: number; holder: number };

// Who holds each first round pick that has been traded, by dpid, kept across the trades of a league in the order they happened
export type FirstsLedger = Map<number, LedgerPick>;

const SIDES = [0, 1] as const;

const isOutstanding = (pick: LedgerPick, season: number, phase: number) =>
	pick.season > season || (pick.season === season && phase <= PHASE.DRAFT);

const owedBy = (
	ledger: FirstsLedger,
	tid: number,
	season: number,
	phase: number,
) =>
	[...ledger.values()].filter(
		(pick) =>
			pick.originalTid === tid &&
			pick.holder !== tid &&
			isOutstanding(pick, season, phase),
	).length;

const moveFirsts = (event: TradeEvent, ledger: FirstsLedger) => {
	for (const k of SIDES) {
		for (const asset of event.teams?.[k].assets ?? []) {
			if (
				"dpid" in asset &&
				asset.round === FIRST_ROUND &&
				typeof asset.season === "number"
			) {
				ledger.set(asset.dpid, {
					originalTid: asset.originalTid,
					season: asset.season,
					holder: event.tids[k],
				});
			}
		}
	}
};

// teams[k].assets is what tids[k] received, so side i sent the assets listed under the other side
const sideOf = (
	event: TradeEvent,
	i: 0 | 1,
	born: ReadonlyMap<number, number>,
	ledger: FirstsLedger,
): TradeSide => {
	const sent = event.teams?.[i === 0 ? 1 : 0].assets ?? [];
	const isVeteran = (pid: number) => {
		const year = born.get(pid);
		return year !== undefined && event.season - year >= VETERAN_AGE;
	};
	return {
		firsts: sent.filter((a) => "dpid" in a && a.round === FIRST_ROUND).length,
		vets: sent.filter((a) => "pid" in a && isVeteran(a.pid)).length,
		owedAfter: owedBy(ledger, event.tids[i], event.season, event.phase ?? 0),
	};
};

// A legacy trade event has no teams and no phase, and gets no sides
export const toTradeSides = (
	event: TradeEvent,
	born: ReadonlyMap<number, number>,
	ledger: FirstsLedger,
): { phase?: number; sent?: [TradeSide, TradeSide] } => {
	if (!event.teams || event.phase === undefined) {
		return {};
	}
	moveFirsts(event, ledger);
	return {
		phase: event.phase,
		sent: [sideOf(event, 0, born, ledger), sideOf(event, 1, born, ledger)],
	};
};
