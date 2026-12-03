import { PHASE } from "../../../../../common/constants.ts";
import type { EventBBGM } from "../../../../../common/types/events.ts";
import type { Phase } from "../../../../../common/types/phase.ts";
import type { PlayerFacts } from "./playerFacts.ts";
import type {
	EvidenceDraftPick,
	EvidenceReSign,
	EvidenceSigning,
} from "../../../../../common/executiveEvidenceTypes.ts";

type SigningEvent = Extract<EventBBGM, { type: "freeAgent" | "reSigned" }>;

// Events saved before signings carried a phase have none. A signing is then
// placed in the phase where most of them happen, free agency or re-signing.
// Only a tenure boundary inside that season, with no event cursor to settle it,
// can put such a signing on the wrong side, because the real phase may have
// been the preseason or the regular season.
const LEGACY_SIGNING_PHASE = {
	freeAgent: PHASE.FREE_AGENCY,
	reSigned: PHASE.RESIGN_PLAYERS,
} as const;

export const signingPhase = (event: SigningEvent): Phase =>
	event.phase ?? LEGACY_SIGNING_PHASE[event.type];

// Seasons the contract pays, counted from its first. A deal signed up to the
// playoffs pays that season too, and a later one starts with the next.
const contractYears = (event: SigningEvent, exp: number) =>
	exp - event.season + (signingPhase(event) <= PHASE.PLAYOFFS ? 1 : 0);

const ratingsAt = (p: PlayerFacts, season: number) =>
	p.ratings.findLast((row) => row.season <= season) ?? p.ratings[0];

export const toSigning = (
	event: EventBBGM,
	tid: number,
	players: ReadonlyMap<number, PlayerFacts>,
): EvidenceSigning | undefined => {
	if (event.type !== "freeAgent" || event.tids[0] !== tid) {
		return undefined;
	}
	const p = players.get(event.pids[0]);
	const { contract } = event;
	const row = p && ratingsAt(p, event.season);
	if (!p || !row || !contract || contract.rookie) {
		return undefined;
	}
	return {
		season: event.season,
		age: event.season - p.born.year,
		pos: row.pos,
		amount: contract.amount,
		years: contractYears(event, contract.exp),
	};
};

export const toReSign = (
	event: EventBBGM,
	tid: number,
): EvidenceReSign | undefined => {
	if (event.type !== "reSigned" || event.tids[0] !== tid || !event.contract) {
		return undefined;
	}
	const { amount, exp } = event.contract;
	return {
		season: event.season,
		amount,
		years: contractYears(event, exp),
	};
};

export const toDraftPick = (
	event: EventBBGM,
	tid: number,
	players: ReadonlyMap<number, PlayerFacts>,
): EvidenceDraftPick | undefined => {
	if (event.type !== "draft" || event.tids?.[0] !== tid || !event.pids) {
		return undefined;
	}
	const p = players.get(event.pids[0]!);
	const row = p && ratingsAt(p, event.season);
	return p && row
		? { season: event.season, age: event.season - p.born.year, pos: row.pos }
		: undefined;
};
