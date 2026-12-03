import { PHASE } from "../../../../common/constants.ts";
import { choice } from "../../../../common/random.ts";
import type {
	GmExecutive,
	ExecutiveTraits,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { actualPhase } from "../../../util/actualPhase.ts";
import { getTraitMode } from "../kernel/traitMode.ts";
import { isGm } from "../kernel/roles.ts";
import { withUrgency } from "../owner/jobSecurity.ts";
import {
	rapportOf,
	schemeFactors,
	withOwnerPull,
	withSchemeDemand,
} from "../owner/influence.ts";
import {
	loadStaffContext,
	type StaffContext,
	type TeamStaff,
} from "../kernel/staffContext.ts";
import { tenureCovers } from "../kernel/tenure.ts";
import {
	NEUTRAL_TRAITS,
	traitsToKnobs,
	type ExecutiveKnobs,
	type TeamTraits,
	type TraitContext,
} from "../kernel/traits.ts";

const NEUTRAL_WEIGHT = 1;

const pickUnweighted = (aiTids: readonly number[]) => choice(aiTids);

export const EMPTY_TRAIT_CONTEXT: TraitContext = {
	forTeam: () => undefined,
	pickInitiator: pickUnweighted,
};

// The coach's schemes shape the draft and free agency weights, which traitsToKnobs derives from the GM's lean, so they are applied to the knobs it returns
const knobsOf = (
	gm: GmExecutive,
	tid: number,
	pressure: number | undefined,
	staff: TeamStaff,
): ExecutiveKnobs => {
	const knobs = traitsToKnobs(traitsOf(gm, tid, pressure, staff));
	return getTraitMode() === "drawn"
		? withSchemeDemand(
				knobs,
				schemeFactors(staff.scheme, rapportOf(staff.coach)),
			)
		: knobs;
};

const buildTeamTraits = (
	gm: GmExecutive,
	tid: number,
	pressure: number | undefined,
	staff: TeamStaff,
): TeamTraits => ({
	knobs: knobsOf(gm, tid, pressure, staff),
	draftedByGm: ({ tid: draftTid, year }) =>
		draftTid === tid &&
		gm.tenures.some((tenure) =>
			tenureCovers(tenure, tid, { season: year, phase: PHASE.DRAFT }),
		),
});

const uniformTraits = (value: number): ExecutiveTraits => ({
	version: 1,
	winNow: value,
	pickValue: value,
	riskTolerance: value,
	capDiscipline: value,
	activity: value,
	endowment: value,
	candor: value,
	positional: {
		QB: value,
		OL: value,
		DL: value,
		LB: value,
		DB: value,
		SKILL: value,
		ST: value,
	},
});

const EXTREME_HIGH = uniformTraits(1);
const EXTREME_LOW = uniformTraits(0);

// Only a drawn GM feels the hot seat and his owner's pull, so the neutral and extreme leagues stay what their names say
const traitsOf = (
	gm: GmExecutive,
	tid: number,
	pressure: number | undefined,
	staff: TeamStaff,
): ExecutiveTraits => {
	const mode = getTraitMode();
	if (mode === "neutral") {
		return NEUTRAL_TRAITS;
	}
	if (mode === "extreme") {
		return tid % 2 === 0 ? EXTREME_HIGH : EXTREME_LOW;
	}
	return withUrgency(withOwnerPull(gm.traits, staff.ownerTraits), pressure);
};

// First GM wins when two claim the same team, like gmInCharge
const indexByTeam = (
	executives: readonly GmExecutive[],
	at: TenureMark,
	staff: StaffContext,
) => {
	const byTid = new Map<number, TeamTraits>();
	for (const gm of executives) {
		for (const tenure of gm.tenures) {
			if (!byTid.has(tenure.tid) && tenureCovers(tenure, tenure.tid, at)) {
				byTid.set(
					tenure.tid,
					buildTeamTraits(
						gm,
						tenure.tid,
						tenure.pressure,
						staff.forTeam(tenure.tid),
					),
				);
			}
		}
	}
	return byTid;
};

const makeContext = (byTid: ReadonlyMap<number, TeamTraits>): TraitContext => {
	const forTeam = (tid: number) => byTid.get(tid);
	const pickInitiator = (aiTids: readonly number[]) => {
		const weights = aiTids.map(
			(tid) => forTeam(tid)?.knobs.tradeAttemptWeight ?? NEUTRAL_WEIGHT,
		);
		return weights.every((weight) => weight === NEUTRAL_WEIGHT)
			? pickUnweighted(aiTids)
			: choice(aiTids, weights);
	};
	return { forTeam, pickInitiator };
};

// A broken executive store must never stop the engine, so the league plays
// on as if personalities were off until the store reads again.
const readExecutives = async () => {
	try {
		return (await idb.cache.executives.getAll()).filter(isGm);
	} catch (error) {
		console.error("Could not read the executives, using neutral GMs", error);
		return undefined;
	}
};

export const loadTraitContext = async (): Promise<TraitContext> => {
	if (getTraitMode() === "off") {
		return EMPTY_TRAIT_CONTEXT;
	}
	const executives = await readExecutives();
	if (executives === undefined) {
		return EMPTY_TRAIT_CONTEXT;
	}
	const at = { season: g.get("season"), phase: actualPhase() };
	return makeContext(indexByTeam(executives, at, await loadStaffContext()));
};
