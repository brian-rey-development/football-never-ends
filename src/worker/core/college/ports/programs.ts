import { realGaussWith, type Rng } from "@fne/kernel";
import type { CollegeTeam } from "@fne/college";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import defaultColleges from "../../../data/defaultColleges.ts";
import {
	PROGRAMS,
	type ProgramSeed,
} from "../../../../common/collegePrograms.ts";
import { boundLevel, createRegime } from "@fne/college";
import { coachNamer } from "./coachNames.ts";

const MAX_PRESTIGE = 100;
const LEVEL_AT_NO_PRESTIGE = 22;
const LEVEL_PER_PRESTIGE = 0.24;
const LEVEL_DEVIATION = 8;

const weightOf = (seed: ProgramSeed) =>
	defaultColleges[seed.weightName ?? seed.name] ?? 0;

// Share of the other programs with a smaller weight, so a school the list does not know sits at the bottom
const prestigeOf = (weight: number, weights: number[]) => {
	const below = weights.filter((other) => other < weight).length;
	return Math.round((MAX_PRESTIGE * below) / Math.max(1, weights.length - 1));
};

const coachingLevelFor = (rng: Rng, prestige: number) =>
	boundLevel(
		realGaussWith(
			rng,
			LEVEL_AT_NO_PRESTIGE + LEVEL_PER_PRESTIGE * prestige,
			LEVEL_DEVIATION,
		),
	);

const createProgram = (
	rng: Rng,
	seed: ProgramSeed,
	ctid: number,
	prestige: number,
	season: number,
	bioInfo: PlayerBioInfoProcessed,
): CollegeTeam => {
	const { name, abbrev, conference, division, state } = seed;
	const coachingLevel = coachingLevelFor(rng, prestige);
	const regime = createRegime(
		rng,
		{ conference, coachingLevel },
		season,
		coachNamer(bioInfo, rng),
	);
	return {
		ctid,
		name,
		abbrev,
		conference,
		division,
		state,
		prestige,
		coachingLevel,
		regime,
		history: [],
	};
};

export const createPrograms = (
	rng: Rng,
	season: number,
	bioInfo: PlayerBioInfoProcessed,
	seeds: readonly ProgramSeed[] = PROGRAMS,
): CollegeTeam[] => {
	const weights = seeds.map(weightOf);
	return seeds.map((seed, ctid) =>
		createProgram(
			rng,
			seed,
			ctid,
			prestigeOf(weights[ctid]!, weights),
			season,
			bioInfo,
		),
	);
};
