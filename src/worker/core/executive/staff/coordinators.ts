import {
	boxMullerWith,
	choiceWith,
	clamp01,
	pickWeightedOrThrow,
} from "@fne/kernel";
import type {
	CoordinatorExecutive,
	DcExecutive,
	OcExecutive,
} from "../../../../common/executiveTypes.ts";
import {
	ATTRIBUTE_CENTER,
	ATTRIBUTE_SPREAD,
	drawAttributes,
	type Attributes,
} from "../kernel/attributes/engine.ts";
import {
	COORDINATOR_MAX_AGE,
	COORDINATOR_MIN_AGE,
	DC_SPEC,
	KNOWLEDGE_CORRELATION,
	OC_SPEC,
} from "../kernel/coordinatorSpec.ts";
import { executiveRng } from "../kernel/rng.ts";
import { isDc, isOc } from "../kernel/roles.ts";
import {
	drawIdentity,
	recenter,
	RECENTER_MIN_BATCH,
	type StaffInput,
} from "./generate.ts";
import type { CoordinatorOpening } from "./plan.ts";

const SHARED_SD = ATTRIBUTE_SPREAD * Math.sqrt(KNOWLEDGE_CORRELATION);
const OWN_SD = ATTRIBUTE_SPREAD * Math.sqrt(1 - KNOWLEDGE_CORRELATION);
const AGES = [COORDINATOR_MIN_AGE, COORDINATOR_MAX_AGE] as const;
const LIKELY = 3;
const POSSIBLE = 1;

const drawKnowledge = <K extends string>(
	keys: readonly K[],
	means: Partial<Record<K, number>>,
	rng: () => number,
): Attributes<K> => {
	const shared = boxMullerWith(rng, 0, SHARED_SD);
	return Object.fromEntries(
		keys.map((key) => [
			key,
			clamp01(
				boxMullerWith(rng, (means[key] ?? ATTRIBUTE_CENTER) + shared, OWN_SD),
			),
		]),
	) as Attributes<K>;
};

const drawSkills = <K extends string>(
	{ knowledge, others }: { knowledge: readonly K[]; others: readonly K[] },
	means: Partial<Record<K, number>>,
	rng: () => number,
): Attributes<K> => ({
	...drawKnowledge(knowledge, means, rng),
	...drawAttributes(others, means, rng),
});

const drawBackground = <B extends string>(
	rng: () => number,
	backgrounds: readonly B[],
	likely: readonly B[],
) =>
	pickWeightedOrThrow(
		rng,
		backgrounds.map(
			(b) => [b, likely.includes(b) ? LIKELY : POSSIBLE] as const,
		),
	);

const drawPerson = <A extends string, B extends string>(
	input: StaffInput,
	eid: number,
	spec: { backgrounds: readonly B[]; likely: Record<A, readonly B[]> },
	archetype: A,
) => {
	const identity = executiveRng(input.seed, eid, "identity");
	const { backgrounds, likely } = spec;
	return {
		eid,
		background: drawBackground(identity, backgrounds, likely[archetype]),
		archetype,
		...drawIdentity(input, identity, "coach", AGES),
		memories: [],
		quotes: [],
	};
};

const tenuresFor = ({ tid, start, head }: CoordinatorOpening) => [
	{ tid, start, hcEid: head.eid },
];

const buildOc = (
	input: StaffInput,
	opening: CoordinatorOpening,
	eid: number,
	archetype: (typeof OC_SPEC.archetypes)[number],
): OcExecutive => ({
	...drawPerson(input, eid, OC_SPEC, archetype),
	role: "oc",
	traits: {
		version: 1,
		...drawSkills(
			OC_SPEC,
			OC_SPEC.means[archetype],
			executiveRng(input.seed, eid, "traits"),
		),
	},
	scheme: opening.head.scheme.offense,
	tenures: tenuresFor(opening),
});

const buildDc = (
	input: StaffInput,
	opening: CoordinatorOpening,
	eid: number,
	archetype: (typeof DC_SPEC.archetypes)[number],
): DcExecutive => ({
	...drawPerson(input, eid, DC_SPEC, archetype),
	role: "dc",
	traits: {
		version: 1,
		...drawSkills(
			DC_SPEC,
			DC_SPEC.means[archetype],
			executiveRng(input.seed, eid, "traits"),
		),
	},
	scheme: opening.head.scheme.defense,
	tenures: tenuresFor(opening),
});

// A single hire keeps its draw, as owners and coaches do
const centeredRole = <
	K extends string,
	P extends { traits: Record<K, number> },
>(
	{ knowledge, others }: { knowledge: readonly K[]; others: readonly K[] },
	drawn: P[],
	fixed: readonly P[],
): P[] =>
	drawn.length < RECENTER_MIN_BATCH
		? drawn
		: recenter([...knowledge, ...others], drawn, fixed);

const archetypeOf = <A>(
	input: StaffInput,
	eid: number,
	spec: { archetypes: readonly A[] },
) => choiceWith(executiveRng(input.seed, eid, "archetype"), spec.archetypes);

const build = (
	input: StaffInput,
	opening: CoordinatorOpening,
	eid: number,
): CoordinatorExecutive =>
	opening.role === "oc"
		? buildOc(input, opening, eid, archetypeOf(input, eid, OC_SPEC))
		: buildDc(input, opening, eid, archetypeOf(input, eid, DC_SPEC));

// One person per opening, with eids in the order of the openings
export const generateCoordinators = (
	input: StaffInput,
	openings: readonly CoordinatorOpening[],
	existing: readonly CoordinatorExecutive[],
): CoordinatorExecutive[] => {
	const drawn = openings.map((opening, i) =>
		build(input, opening, input.firstEid + i),
	);
	return [
		...centeredRole(OC_SPEC, drawn.filter(isOc), existing.filter(isOc)),
		...centeredRole(DC_SPEC, drawn.filter(isDc), existing.filter(isDc)),
	].toSorted((a, b) => a.eid - b.eid);
};
