import type { Contract } from "../../common/types/contract.ts";
import type { EventBBGM } from "../../common/types/events.ts";
import type { Player } from "../../common/types/player.ts";
import type { GmMetricKey } from "./metricKeys.ts";
import { mean } from "./stats.ts";
import type { Decisions, DraftRow, SigningRow } from "./runResult.ts";

export type DecisionPlayer = Pick<Player, "contracts"> & {
	born: Pick<Player["born"], "year">;
	ratings: { season: number; pos: string }[];
};

export type DecisionSource = {
	events: readonly EventBBGM[];
	players: ReadonlyMap<number, DecisionPlayer>;
};

const positionIn = (p: DecisionPlayer, season: number) =>
	(p.ratings.find((row) => row.season === season) ?? p.ratings[0])?.pos;

const toDraft = (
	event: EventBBGM,
	p: DecisionPlayer,
	tid: number,
): DraftRow | undefined => {
	const pos = positionIn(p, event.season);
	return pos === undefined
		? undefined
		: { season: event.season, tid, age: event.season - p.born.year, pos };
};

// The contract is looked up by the event that created it, because the event of a signing carries no phase on this tree and so cannot say how many seasons the deal pays
const toSigning = (
	event: EventBBGM,
	p: DecisionPlayer,
	tid: number,
	type: Contract["type"],
): SigningRow | undefined => {
	const contract = p.contracts.find(
		(candidate) => candidate.eid === event.eid && candidate.type === type,
	);
	const draft = toDraft(event, p, tid);
	return (
		contract &&
		draft && {
			...draft,
			amount: contract.amounts[0]!,
			years: contract.amounts.length,
		}
	);
};

const keep = <T>(rows: T[], row: T | undefined) => {
	if (row) {
		rows.push(row);
	}
};

const addEvent = (
	result: Decisions,
	event: EventBBGM,
	p: DecisionPlayer,
	tid: number,
) => {
	if (event.type === "draft") {
		keep(result.drafts, toDraft(event, p, tid));
	} else if (event.type === "freeAgent") {
		keep(result.signings, toSigning(event, p, tid, "freeAgent"));
	} else if (event.type === "reSigned") {
		keep(result.reSigns, toSigning(event, p, tid, "reSign"));
	}
};

export const extractDecisions = (
	{ events, players }: DecisionSource,
	tids: ReadonlySet<number>,
): Decisions => {
	const result: Decisions = { drafts: [], signings: [], reSigns: [] };
	for (const event of events) {
		const pid = event.pids?.[0];
		const tid = event.tids?.[0];
		const p = pid === undefined ? undefined : players.get(pid);
		if (p && tid !== undefined && tids.has(tid)) {
			addEvent(result, event, p, tid);
		}
	}
	return result;
};

const DRAFT_AGE_OLDER = 22;

const share = (rows: readonly DraftRow[], test: (row: DraftRow) => boolean) =>
	rows.filter(test).length / rows.length;

// What one team did, measured on the decisions themselves rather than through the public evidence. A metric with nothing behind it is left out, so it never reads as zero.
export const decisionMetrics = (
	decisions: Decisions,
	tid: number,
): Partial<Record<GmMetricKey, number>> => {
	const drafts = decisions.drafts.filter((row) => row.tid === tid);
	const years = [...decisions.signings, ...decisions.reSigns]
		.filter((row) => row.tid === tid)
		.map((row) => row.years);
	return {
		...(drafts.length > 0 && {
			draftAge: share(drafts, (row) => row.age >= DRAFT_AGE_OLDER),
			draftShareOL: share(drafts, (row) => row.pos === "OL"),
		}),
		...(years.length > 0 && { contractYears: mean(years) }),
	};
};
