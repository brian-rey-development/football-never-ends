import { clamp01 } from "@fne/kernel";
import { PHASE } from "../../../../common/constants.ts";
import type {
	CoachScheme,
	PositionGroup,
} from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { Player } from "../../../../common/types/player.ts";
import { POSITION_GROUP } from "../kernel/archetypes.ts";
import { SCHEME_DEMAND } from "../kernel/coachSpec.ts";

// A GM who hires a coach starts on good terms, since he picked him
export const HIRED_RAPPORT = 0.6;
// A coach with no history of results or arrivals sits in the middle
export const DEFAULT_RAPPORT = 0.5;
// Each season moves rapport 30 percent of the way to what the season showed, so one season never turns a bad relationship into a good one
export const RAPPORT_KEEP = 0.7;
// A 13 and 4 team (0.76) pulls the target up by about a quarter, a 4 and 13 team down by the same
const RESULT_SWING = 1;
// Every arrival who fits the scheme, against none, moves the target by 0.4 around the middle
const FIT_SWING = 0.4;
const EVEN = 0.5;

export type SeasonEvidence = {
	// Undefined when the coach has no judged season yet
	winPct: number | undefined;
	// The share of the GM's new arrivals at positions his scheme leans on, undefined with no arrivals
	fitShare: number | undefined;
};

export const rapportTarget = ({ winPct, fitShare }: SeasonEvidence) =>
	clamp01(
		EVEN +
			(winPct === undefined ? 0 : RESULT_SWING * (winPct - EVEN)) +
			(fitShare === undefined ? 0 : FIT_SWING * (fitShare - EVEN)),
	);

export const nextRapport = (
	current: number,
	evidence: SeasonEvidence,
): number => {
	if (evidence.winPct === undefined && evidence.fitShare === undefined) {
		return current;
	}
	return clamp01(
		RAPPORT_KEEP * current + (1 - RAPPORT_KEEP) * rapportTarget(evidence),
	);
};

const demands = (scheme: CoachScheme, group: PositionGroup) =>
	(SCHEME_DEMAND[scheme.offense][group] ?? 1) > 1 ||
	(SCHEME_DEMAND[scheme.defense][group] ?? 1) > 1;

export const fitShareOf = (
	scheme: CoachScheme,
	arrivals: readonly PositionGroup[],
) =>
	arrivals.length === 0
		? undefined
		: arrivals.filter((group) => demands(scheme, group)).length /
			arrivals.length;

const ARRIVAL_TYPES: ReadonlySet<string> = new Set([
	"draft",
	"freeAgent",
	"trade",
]);

// The last offseason belongs to the previous season number, since the season number moves in the preseason
const inWindow = (tx: { season: number; phase: Phase }, season: number) =>
	tx.season === season ||
	(tx.season === season - 1 && tx.phase > PHASE.PLAYOFFS);

// One pass over the team's players, reading the transaction that brought each one to this team
export const arrivalGroups = (
	players: readonly Player[],
	tid: number,
	season: number,
): PositionGroup[] =>
	players.flatMap((p) => {
		const arrival = p.transactions?.findLast((tx) => tx.tid === tid);
		const pos = p.ratings.at(-1)?.pos;
		const group = pos === undefined ? undefined : POSITION_GROUP[pos];
		return arrival &&
			group !== undefined &&
			ARRIVAL_TYPES.has(arrival.type) &&
			inWindow(arrival, season)
			? [group]
			: [];
	});
