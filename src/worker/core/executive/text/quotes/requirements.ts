import type { FrameRequirement, QuoteFactKey } from "./frames/schema.ts";

type Facts = Partial<Record<QuoteFactKey, string>>;

const EARLY_ROUNDS: ReadonlySet<string> = new Set(["first", "second"]);
const YOUNG_AGE_LIMIT = 27;
const VETERAN_AGE_FLOOR = 29;
const RECORD = /^(\d+)-(\d+)/;

const ageOf = (facts: Facts) =>
	facts.playerAge === undefined ? Number.NaN : Number(facts.playerAge);

const recordMargin = (facts: Facts) => {
	const match = RECORD.exec(facts.record ?? "");
	return match === null ? 0 : Number(match[1]) - Number(match[2]);
};

// pickSent and earlyPick are trade-only. A trade's round is the pick sent
// away, while draft night's round is the pick made, so on draft night they
// would gate on the wrong fact; the importer rejects them there.
const RULES: Record<FrameRequirement, (facts: Facts) => boolean> = {
	pickSent: (facts) => facts.round !== undefined,
	earlyPick: (facts) => EARLY_ROUNDS.has(facts.round ?? ""),
	ageUnder27: (facts) => ageOf(facts) < YOUNG_AGE_LIMIT,
	ageOver29: (facts) => ageOf(facts) > VETERAN_AGE_FLOOR,
	winningRecord: (facts) => recordMargin(facts) > 0,
	losingRecord: (facts) => recordMargin(facts) < 0,
	recordChanged: (facts) =>
		facts.record !== undefined &&
		facts.recordLastSeason !== undefined &&
		facts.record !== facts.recordLastSeason,
};

export const meetsRequirements =
	(facts: Facts) => (requires: readonly FrameRequirement[] | undefined) =>
		(requires ?? []).every((requirement) => RULES[requirement](facts));
