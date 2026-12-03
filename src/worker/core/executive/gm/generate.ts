import { StreamEid, shuffled } from "@fne/kernel";
import type {
	GmExecutive,
	ExecutiveArchetype,
	ExecutiveBackground,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import { BACKGROUND_WEIGHTS } from "../kernel/archetypes.ts";
import { MAX_BACKGROUND_OWNERS } from "../../../../common/executiveBackgrounds.ts";
import {
	drawExecutiveName,
	executiveNameKey,
	hasUsableNamePool,
} from "../text/names.ts";
import { isActiveAiTeam } from "../kernel/teams.ts";
import { executiveRng, sampleCumSum } from "../kernel/rng.ts";
import { centerLeagueTraits, drawTraits } from "../kernel/traits.ts";
import { drawVoice } from "../text/voice.ts";
import { hasOpenTenure } from "../kernel/tenure.ts";

const MIN_AGE = 38;
const MAX_AGE = 68;
const FEMALE_GM_SHARE_MALE_LEAGUE = 0.1;
const FEMALE_GM_SHARE_FEMALE_LEAGUE = 1;

type Gender = GmExecutive["gender"];

export type GenerateInput = {
	seed: number;
	season: number;
	phase: Phase;
	// Carried into every tenure start, see TenureMark
	eventEid?: number;
	teams: { tid: number; disabled?: boolean }[];
	userTids: number[];
	spectator: boolean;
	bios: Record<Gender, PlayerBioInfoProcessed>;
	leagueGender: Gender;
	firstEid: number;
	// The oldest a hire can be, for a team that replaces a GM and wants years out of the next one
	maxAge?: number;
};

// Explicit, because the balanced mix cycles this list and then shuffles it, so
// reordering it would re-roll every seeded league
export const ARCHETYPES = [
	"gambler",
	"draftBuilder",
	"accountant",
	"traditionalist",
	"opportunist",
] as const satisfies readonly ExecutiveArchetype[];

const archetypeMix = (seed: number, count: number): ExecutiveArchetype[] => {
	const cycled = Array.from(
		{ length: count },
		(_, i) => ARCHETYPES[i % ARCHETYPES.length]!,
	);
	return shuffled(cycled, executiveRng(seed, StreamEid.leagueMix, "identity"));
};

const availableBackgrounds = (
	archetype: ExecutiveArchetype,
	owners: ReadonlyMap<ExecutiveBackground, number>,
) => {
	const all = BACKGROUND_WEIGHTS[archetype];
	const free = all.filter(
		([background]) => (owners.get(background) ?? 0) < MAX_BACKGROUND_OWNERS,
	);
	return free.length > 0 ? free : all;
};

// One draw whatever the pool, so the rest of the identity stream (age, gender, name) does not move
const drawBackground = (
	archetype: ExecutiveArchetype,
	rng: () => number,
	owners: ReadonlyMap<ExecutiveBackground, number>,
): ExecutiveBackground => {
	let total = 0;
	const cumulative = availableBackgrounds(archetype, owners).map(
		([background, weight]): [ExecutiveBackground, number] => {
			total += weight;
			return [background, total];
		},
	);
	return sampleCumSum(rng, cumulative);
};

const drawAge = (rng: () => number, maxAge: number) =>
	MIN_AGE + Math.floor(rng() * (maxAge - MIN_AGE + 1));

const drawGender = (rng: () => number, leagueGender: Gender): Gender => {
	const femaleShare =
		leagueGender === "female"
			? FEMALE_GM_SHARE_FEMALE_LEAGUE
			: FEMALE_GM_SHARE_MALE_LEAGUE;
	return rng() < femaleShare ? "female" : "male";
};

const nameBio = (input: IdentityInput, gender: Gender) =>
	hasUsableNamePool(input.bios[gender]) ? input.bios[gender] : input.bios.male;

const drawOwnedVoice = (
	seed: number,
	eid: number,
	background: ExecutiveBackground,
	ticOwners: Map<string, number>,
) => {
	const voice = drawVoice(
		background,
		executiveRng(seed, eid, "voice"),
		ticOwners,
	);
	for (const tic of voice.tics) {
		ticOwners.set(tic, (ticOwners.get(tic) ?? 0) + 1);
	}
	return voice;
};

type IdentityInput = Omit<GenerateInput, "teams" | "userTids" | "spectator">;

type Owners = {
	tics: Map<string, number>;
	backgrounds: Map<ExecutiveBackground, number>;
};

const newOwners = (): Owners => ({
	tics: new Map(),
	backgrounds: new Map(),
});

const tenureStart = (input: IdentityInput): TenureMark => ({
	season: input.season,
	phase: input.phase,
	...(input.eventEid === undefined ? {} : { eventEid: input.eventEid }),
});

const buildExecutive = (
	input: IdentityInput,
	tid: number,
	eid: number,
	archetype: ExecutiveArchetype,
	taken: Set<string>,
	owners: Owners,
): GmExecutive => {
	const identity = executiveRng(input.seed, eid, "identity");
	const background = drawBackground(archetype, identity, owners.backgrounds);
	owners.backgrounds.set(
		background,
		(owners.backgrounds.get(background) ?? 0) + 1,
	);
	const age = drawAge(identity, input.maxAge ?? MAX_AGE);
	const gender = drawGender(identity, input.leagueGender);
	const name = drawExecutiveName(identity, nameBio(input, gender), taken);
	taken.add(executiveNameKey(name.firstName, name.lastName));
	const voice = drawOwnedVoice(input.seed, eid, background, owners.tics);
	return {
		eid,
		role: "gm",
		...name,
		gender,
		born: { year: input.season - age },
		background,
		archetype,
		traits: drawTraits(archetype, executiveRng(input.seed, eid, "traits")),
		voice,
		tenures: [{ tid, start: tenureStart(input) }],
		memories: [],
		quotes: [],
	};
};

export const generateExecutives = (input: GenerateInput): GmExecutive[] => {
	const tids = input.teams
		.filter((team) => isActiveAiTeam(team, input))
		.map((team) => team.tid);
	const mix = archetypeMix(input.seed, tids.length);
	const taken = new Set<string>();
	const owners = newOwners();
	const drawn = tids.map((tid, i) =>
		buildExecutive(input, tid, input.firstEid + i, mix[i]!, taken, owners),
	);
	const centered = centerLeagueTraits(drawn.map((gm) => gm.traits));
	return drawn.map((gm, i) => ({ ...gm, traits: centered[i]! }));
};

export type ReplacementInput = Omit<IdentityInput, "firstEid"> & {
	tids: number[];
	firstEid: number;
	existing: readonly GmExecutive[];
};

const leastUsedArchetype = (
	counts: ReadonlyMap<ExecutiveArchetype, number>,
	rng: () => number,
): ExecutiveArchetype => {
	const used = (a: ExecutiveArchetype) => counts.get(a) ?? 0;
	const fewest = Math.min(...ARCHETYPES.map(used));
	const tied = ARCHETYPES.filter((a) => used(a) === fewest);
	return tied[Math.floor(rng() * tied.length)]!;
};

const countArchetypes = (gms: readonly GmExecutive[]) => {
	const counts = new Map<ExecutiveArchetype, number>();
	for (const gm of gms) {
		counts.set(gm.archetype, (counts.get(gm.archetype) ?? 0) + 1);
	}
	return counts;
};

const countOwners = (gms: readonly GmExecutive[]): Owners => {
	const owners = newOwners();
	for (const gm of gms) {
		owners.backgrounds.set(
			gm.background,
			(owners.backgrounds.get(gm.background) ?? 0) + 1,
		);
		for (const tic of gm.voice.tics) {
			owners.tics.set(tic, (owners.tics.get(tic) ?? 0) + 1);
		}
	}
	return owners;
};

// Centering a batch moves its mean by about 0.15 / sqrt(n) at most, so for a
// few hires it is below the spread the league already has. A half imported
// league or a large expansion is where the shift would show, so only a batch
// bigger than this is centered.
export const RECENTER_MIN_HIRES = 4;

const recenter = (hires: GmExecutive[], employed: readonly GmExecutive[]) => {
	if (hires.length <= RECENTER_MIN_HIRES) {
		return hires;
	}
	const centered = centerLeagueTraits(
		hires.map((gm) => gm.traits),
		employed.map((gm) => gm.traits),
	);
	return hires.map((gm, i) => ({ ...gm, traits: centered[i]! }));
};

// For hires into a league that already has GMs. A lone hire skips centering,
// which would flatten it to neutral, and the archetype mix stays balanced by
// hiring the least common one.
export const generateReplacements = (
	input: ReplacementInput,
): GmExecutive[] => {
	const employed = input.existing.filter(hasOpenTenure);
	const archetypes = countArchetypes(employed);
	const owners = countOwners(employed);
	const taken = new Set(
		input.existing.map((gm) => executiveNameKey(gm.firstName, gm.lastName)),
	);
	const hires = input.tids.map((tid, i) => {
		const eid = input.firstEid + i;
		const rng = executiveRng(input.seed, eid, "archetype");
		const archetype = leastUsedArchetype(archetypes, rng);
		archetypes.set(archetype, (archetypes.get(archetype) ?? 0) + 1);
		return buildExecutive(input, tid, eid, archetype, taken, owners);
	});
	return recenter(hires, employed);
};
