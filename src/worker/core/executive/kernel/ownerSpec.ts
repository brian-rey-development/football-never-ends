import type {
	OwnerArchetype,
	OwnerBackground,
	OwnerTraits,
} from "../../../../common/executiveTypes.ts";
import { neutralAttributes } from "./attributes/engine.ts";

export const OWNER_KEYS = [
	"ambition",
	"patience",
	"frugality",
	"involvement",
] as const satisfies readonly Exclude<keyof OwnerTraits, "version">[];

export type OwnerKey = (typeof OWNER_KEYS)[number];

// Explicit order, because the balanced mix cycles it
export const OWNER_ARCHETYPES = [
	"championChaser",
	"businessman",
	"steward",
	"meddler",
	"familyOwner",
] as const satisfies readonly OwnerArchetype[];

export const OWNER_MEANS: Record<
	OwnerArchetype,
	Partial<Record<OwnerKey, number>>
> = {
	championChaser: { ambition: 0.85, patience: 0.3, frugality: 0.25 },
	businessman: { ambition: 0.4, frugality: 0.85, involvement: 0.45 },
	steward: { ambition: 0.45, patience: 0.8, involvement: 0.25 },
	meddler: { ambition: 0.65, patience: 0.3, involvement: 0.9 },
	familyOwner: { patience: 0.7, frugality: 0.6, involvement: 0.4 },
};

const LIKELY = 3;
const POSSIBLE = 1;

const OWNER_BACKGROUNDS: readonly OwnerBackground[] = [
	"inheritance",
	"finance",
	"technology",
	"realEstate",
	"energy",
	"retail",
	"media",
	"formerPlayer",
];

const LIKELY_BACKGROUNDS: Record<OwnerArchetype, OwnerBackground[]> = {
	championChaser: ["technology", "finance", "energy"],
	businessman: ["finance", "realEstate", "retail"],
	steward: ["inheritance", "media"],
	meddler: ["technology", "retail", "formerPlayer"],
	familyOwner: ["inheritance"],
};

export const ownerBackgroundWeights = (
	archetype: OwnerArchetype,
): (readonly [OwnerBackground, number])[] =>
	OWNER_BACKGROUNDS.map((background) => [
		background,
		LIKELY_BACKGROUNDS[archetype].includes(background) ? LIKELY : POSSIBLE,
	]);

export const NEUTRAL_OWNER_TRAITS: OwnerTraits = {
	version: 1,
	...neutralAttributes(OWNER_KEYS),
};

export const OWNER_MIN_AGE = 45;
export const OWNER_MAX_AGE = 84;
// How long the founding owners have already held their teams
export const OWNER_MAX_YEARS_OWNED = 35;
