import { PHASE } from "../../../../common/constants.ts";
import type {
	Executive,
	ExecutiveTenure,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";

// Expansion and fantasy drafts interrupt whichever phase the league was in, so
// their phase number says nothing about when they happen. Without a cursor they
// rank with the draft, which is what they are.
const phaseRank = (phase: Phase): Phase =>
	phase < PHASE.PRESEASON ? PHASE.DRAFT : phase;

// Cursors are exact within a season, so when both marks have one they decide
// and the phase is only the fallback for marks that lack one.
export const compareMarks = (a: TenureMark, b: TenureMark): number => {
	if (a.season !== b.season) {
		return a.season - b.season;
	}
	if (a.eventEid !== undefined && b.eventEid !== undefined) {
		return a.eventEid - b.eventEid;
	}
	return phaseRank(a.phase) - phaseRank(b.phase);
};

export const tenureCovers = (
	t: ExecutiveTenure,
	tid: number,
	at: TenureMark,
): boolean =>
	t.tid === tid &&
	compareMarks(at, t.start) >= 0 &&
	(t.end === undefined || compareMarks(at, t.end) < 0);

export const gmInCharge = (
	executives: readonly Executive[],
	tid: number,
	at: TenureMark,
): Executive | undefined =>
	executives.find(
		(executive) =>
			executive.role === "gm" &&
			executive.tenures.some((t) => tenureCovers(t, tid, at)),
	);

type Tenured = { tenures: readonly ExecutiveTenure[] };

export const isOpen = (tenure: ExecutiveTenure) => tenure.end === undefined;

export const openTenureOf = (person: Tenured) => person.tenures.find(isOpen);

export const hasOpenTenure = (person: Tenured) => person.tenures.some(isOpen);

export const openTenureOn = (person: Tenured, tid: number) =>
	person.tenures.find((tenure) => tenure.tid === tid && isOpen(tenure));

// The last season of a tenure that has begun, never past the current one
export const lastSeasonInCharge = (
	tenure: ExecutiveTenure,
	currentSeason: number,
) => Math.min(currentSeason, tenure.end?.season ?? currentSeason);

// Counts a season for each one the tenures touch, so a job taken this week is one year
export const yearsInRole = (
	tenures: readonly ExecutiveTenure[],
	currentSeason: number,
) =>
	tenures.reduce(
		(total, tenure) =>
			total +
			Math.max(
				1,
				lastSeasonInCharge(tenure, currentSeason) - tenure.start.season + 1,
			),
		0,
	);

// A season counts once it has been played, so a tenure that began after the playoffs starts counting the next year
export const firstSeasonPlayed = (tenure: ExecutiveTenure) =>
	tenure.start.season + (tenure.start.phase > PHASE.PLAYOFFS ? 1 : 0);

export const lastSeasonPlayed = (
	tenure: ExecutiveTenure,
	currentSeason: number,
) =>
	tenure.end
		? tenure.end.season - (tenure.end.phase > PHASE.PLAYOFFS ? 0 : 1)
		: currentSeason;

const PHASES_PER_SEASON = PHASE.FREE_AGENCY + 1;

// Where a mark sits on the line of seasons. A season is lived phase by phase,
// from the preseason to free agency, so a mark in the draft is past half of it.
// The expansion and fantasy drafts count as the start of the season.
const seasonsAt = ({ season, phase }: { season: number; phase: Phase }) =>
	season + Math.max(0, phase) / PHASES_PER_SEASON;

// Seasons in charge, with the season in progress counted only as far as it has gone
export const seasonsInCharge = (
	tenures: readonly ExecutiveTenure[],
	now: { season: number; phase: Phase },
) =>
	tenures.reduce(
		(total, tenure) =>
			total +
			Math.max(0, seasonsAt(tenure.end ?? now) - seasonsAt(tenure.start)),
		0,
	);
