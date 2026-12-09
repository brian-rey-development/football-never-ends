import { StreamEid, pickWeightedOrThrow, shuffled } from "@fne/kernel";
import { PHASE } from "../../../../common/constants.ts";
import type {
	CoachArchetype,
	CoachExecutive,
	Executive,
	ExecutiveTenure,
	OwnerArchetype,
	OwnerExecutive,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import type { GameAttributesLeague } from "../../../../common/types/gameAttributes.ts";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import {
	centerAttributes,
	drawAttributes,
} from "../kernel/attributes/engine.ts";
import {
	COACH_ADDED_KEYS,
	COACH_ALL_KEYS,
	COACH_ARCHETYPES,
	COACH_KEYS,
	COACH_MAX_AGE,
	COACH_MAX_YEARS_IN_JOB,
	COACH_MEANS,
	COACH_MIN_AGE,
	coachBackgroundWeights,
	defenseWeights,
	offenseWeights,
} from "../kernel/coachSpec.ts";
import {
	drawExecutiveName,
	executiveNameKey,
	hasUsableNamePool,
} from "../text/names.ts";
import {
	OWNER_ARCHETYPES,
	OWNER_KEYS,
	OWNER_MAX_AGE,
	OWNER_MAX_YEARS_OWNED,
	OWNER_MEANS,
	OWNER_MIN_AGE,
	ownerBackgroundWeights,
} from "../kernel/ownerSpec.ts";
import { executiveRng } from "../kernel/rng.ts";

type Gender = GameAttributesLeague["gender"];

export type StaffInput = {
	seed: number;
	at: TenureMark;
	bios: Record<Gender, PlayerBioInfoProcessed>;
	leagueGender: Gender;
	firstEid: number;
	// Every name already in use, which grows as people are drawn
	taken: Set<string>;
	// A league's first staff has been in place for years, a later hire starts now
	founding: boolean;
};

// The NFL has had about one woman among its principal owners in ten and no female head coach, so the shares lean that way in a men's league
const FEMALE_SHARE = { owner: 0.12, coach: 0.03 } as const;

const balancedMix = <A>(
	archetypes: readonly A[],
	count: number,
	rng: () => number,
) =>
	shuffled(
		Array.from({ length: count }, (_, i) => archetypes[i % archetypes.length]!),
		rng,
	);

const drawGender = (
	rng: () => number,
	role: keyof typeof FEMALE_SHARE,
	leagueGender: Gender,
): Gender =>
	leagueGender === "female" || rng() < FEMALE_SHARE[role] ? "female" : "male";

export const drawIdentity = (
	input: StaffInput,
	rng: () => number,
	role: keyof typeof FEMALE_SHARE,
	[minAge, maxAge]: readonly [number, number],
) => {
	const age = minAge + Math.floor(rng() * (maxAge - minAge + 1));
	const gender = drawGender(rng, role, input.leagueGender);
	const bio = hasUsableNamePool(input.bios[gender])
		? input.bios[gender]
		: input.bios.male;
	const name = drawExecutiveName(rng, bio, input.taken);
	input.taken.add(executiveNameKey(name.firstName, name.lastName));
	return { ...name, gender, born: { year: input.at.season - age } };
};

const startOf = (
	input: StaffInput,
	rng: () => number,
	maxYears: number,
): TenureMark =>
	input.founding
		? {
				season: input.at.season - Math.floor(rng() * (maxYears + 1)),
				phase: PHASE.PRESEASON,
			}
		: input.at;

const tenureFor = (
	tid: number | undefined,
	start: TenureMark,
	reviewedFrom: number,
	extra: Partial<ExecutiveTenure> = {},
): ExecutiveTenure[] =>
	tid === undefined ? [] : [{ tid, start, reviewedFrom, ...extra }];

const buildOwner = (
	input: StaffInput,
	tid: number,
	eid: number,
	archetype: OwnerArchetype,
): OwnerExecutive => {
	const identity = executiveRng(input.seed, eid, "identity");
	const background = pickWeightedOrThrow(
		identity,
		ownerBackgroundWeights(archetype),
	);
	const person = drawIdentity(input, identity, "owner", [
		OWNER_MIN_AGE,
		OWNER_MAX_AGE,
	]);
	const traits = drawAttributes(
		OWNER_KEYS,
		OWNER_MEANS[archetype],
		executiveRng(input.seed, eid, "traits"),
	);
	const start = startOf(input, identity, OWNER_MAX_YEARS_OWNED);
	return {
		eid,
		role: "owner",
		...person,
		background,
		archetype,
		traits: { version: 1, ...traits },
		tenures: tenureFor(tid, start, input.at.season),
		memories: [],
		quotes: [],
	};
};

// The attributes a version 2 coach adds, which an upgraded save draws the same way
export const drawAddedCoachTraits = (
	seed: number,
	eid: number,
	archetype: CoachArchetype,
) =>
	drawAttributes(
		COACH_ADDED_KEYS,
		COACH_MEANS[archetype],
		executiveRng(seed, eid, "coachExtraTraits"),
	);

// A coach hired by nobody yet (tid undefined) goes into the pool of candidates
export const buildCoach = (
	input: StaffInput,
	tid: number | undefined,
	eid: number,
	archetype: CoachArchetype,
): CoachExecutive => {
	const identity = executiveRng(input.seed, eid, "identity");
	const background = pickWeightedOrThrow(
		identity,
		coachBackgroundWeights(archetype),
	);
	const person = drawIdentity(input, identity, "coach", [
		COACH_MIN_AGE,
		COACH_MAX_AGE,
	]);
	const traits = drawAttributes(
		COACH_KEYS,
		COACH_MEANS[archetype],
		executiveRng(input.seed, eid, "traits"),
	);
	const schemeRng = executiveRng(input.seed, eid, "archetype");
	const start = startOf(input, identity, COACH_MAX_YEARS_IN_JOB);
	return {
		eid,
		role: "coach",
		...person,
		background,
		archetype,
		traits: {
			version: 2,
			...traits,
			...drawAddedCoachTraits(input.seed, eid, archetype),
		},
		scheme: {
			offense: pickWeightedOrThrow(schemeRng, offenseWeights(archetype)),
			defense: pickWeightedOrThrow(schemeRng, defenseWeights(archetype)),
		},
		collegeStints: [],
		tenures: tenureFor(tid, start, input.at.season, { rapport: 0.5 }),
		memories: [],
		quotes: [],
	};
};

export const recenter = <
	K extends string,
	P extends { traits: Record<K, number> },
>(
	keys: readonly K[],
	batch: P[],
	fixed: readonly P[],
): P[] => {
	const centered = centerAttributes(
		keys,
		batch.map((p) => p.traits),
		fixed.map((p) => p.traits),
	);
	return batch.map((p, i) => ({
		...p,
		traits: { ...p.traits, ...centered[i]! },
	}));
};

// A single hire keeps its draw, since centering one person would flatten him to the norm
export const RECENTER_MIN_BATCH = 4;

export const generateOwners = (
	input: StaffInput,
	tids: readonly number[],
	fixed: readonly OwnerExecutive[],
): OwnerExecutive[] => {
	const mix = balancedMix(
		OWNER_ARCHETYPES,
		tids.length,
		executiveRng(input.seed, StreamEid.ownerMix, "identity"),
	);
	const drawn = tids.map((tid, i) =>
		buildOwner(input, tid, input.firstEid + i, mix[i]!),
	);
	return drawn.length < RECENTER_MIN_BATCH
		? drawn
		: recenter(OWNER_KEYS, drawn, fixed);
};

// tids may hold undefined for a candidate with no team
export const generateCoaches = (
	input: StaffInput,
	tids: readonly (number | undefined)[],
	fixed: readonly CoachExecutive[],
	mixSalt = 0,
): CoachExecutive[] => {
	const mix = balancedMix(
		COACH_ARCHETYPES,
		tids.length,
		executiveRng(input.seed, StreamEid.coachMix - mixSalt, "identity"),
	);
	const drawn = tids.map((tid, i) =>
		buildCoach(input, tid, input.firstEid + i, mix[i]!),
	);
	return drawn.length < RECENTER_MIN_BATCH
		? drawn
		: recenter(COACH_ALL_KEYS, drawn, fixed);
};

export const takenNames = (people: readonly Executive[]) =>
	new Set(people.map((p) => executiveNameKey(p.firstName, p.lastName)));
