import { deriveSeed, clamp } from "@fne/kernel";
import type { CollegeCareer, CollegePlayer } from "../types.ts";

export const ELIGIBILITY = 4;
export const SEASONS_BEFORE_DRAFT = 3;
const UINT32 = 2 ** 32;

export const careerOf = (p: CollegePlayer): CollegeCareer => {
	if (!p.collegeCareer) {
		throw new Error(`College player ${p.pid} has no college career`);
	}
	return p.collegeCareer;
};

const redshirtedIn = (career: CollegeCareer, season: number) =>
	career.redshirted && career.intakeSeason === season;

// The count after the season that just ended, which a redshirt year does not use
export const seasonsPlayedAfter = (career: CollegeCareer, season: number) =>
	career.seasonsPlayed + (redshirtedIn(career, season) ? 0 : 1);

export const leavesNow = (p: CollegePlayer, season: number) =>
	seasonsPlayedAfter(careerOf(p), season) >= ELIGIBILITY;

// Seasons of eligibility he would still have after this one
export const yearsLeft = (p: CollegePlayer, season: number) =>
	Math.max(0, ELIGIBILITY - seasonsPlayedAfter(careerOf(p), season));

export const eligibleEarly = (p: CollegePlayer, season: number) =>
	!leavesNow(p, season) &&
	season - careerOf(p).intakeSeason + 1 >= SEASONS_BEFORE_DRAFT;

// What the advisory board tells an underclassman who asks, from where the market ranks him among the players who could be drafted
export type Advisory = "first" | "second" | "stay";

export const advisoryOf = (rank: number, teams: number): Advisory => {
	if (rank <= teams) {
		return "first";
	}
	return rank <= 2 * teams ? "second" : "stay";
};

export type DeclareFacts = {
	advisory: Advisory;
	// How full the class is at his position against a usual year, from -1 to 1
	crowding: number;
	// A long injury this season or a history of them
	hurt: boolean;
	starts: boolean;
	// How strong his program is, from 0 to 1
	programStrength: number;
	age: number;
	yearsLeft: number;
};

// Each factor moves the log-odds of declaring. The base sets the share of early entrants in a class.
export const DECLARE_WEIGHTS = {
	base: -0.2,
	advisory: { first: 3.2, second: 1.2, stay: -1.6 },
	crowding: -0.6,
	hurt: -0.7,
	bench: -1.2,
	programStrength: -0.6,
	ageYear: 0.35,
	extraYearLeft: -0.3,
};

const NEUTRAL_STRENGTH = 0.5;
const NEUTRAL_AGE = 21;

// The seam for the character project, which adds its term here
const characterTerm = () => 0;

export const declareLogOdds = (facts: DeclareFacts) => {
	const w = DECLARE_WEIGHTS;
	return (
		w.base +
		w.advisory[facts.advisory] +
		w.crowding * facts.crowding +
		(facts.hurt ? w.hurt : 0) +
		(facts.starts ? 0 : w.bench) +
		w.programStrength * (facts.programStrength - NEUTRAL_STRENGTH) +
		w.ageYear * (facts.age - NEUTRAL_AGE) +
		w.extraYearLeft * (facts.yearsLeft - 1) +
		characterTerm()
	);
};

// A player's own draw, the same whoever else is drawn before him, so a replay over fewer players decides the same
export const uniformFor = (
	seed: number,
	season: number,
	pid: number,
	salt: string,
) => deriveSeed(seed, season, salt, pid) / UINT32;

const chance = (logOdds: number) => 1 / (1 + Math.exp(-logOdds));

export const declares = (logOdds: number, u: number) => u < chance(logOdds);

export type Outlook = "declare" | "undecided" | "return";

const OUTLOOK_NOISE = 1;
const OUTLOOK_CUT = 0.85;
const LOWEST_DRAW = 0.02;

const bounded = (u: number) => clamp(u, LOWEST_DRAW, 1 - LOWEST_DRAW);

// An error with a bell shape and no far tail, from one draw
export const errorFrom = (u: number) => {
	const draw = bounded(u);
	return Math.log(draw / (1 - draw));
};

// What the public expects, which is the same odds seen through an error of its own and cut into three levels
export const outlookOf = (logOdds: number, u: number): Outlook => {
	const seen = logOdds + OUTLOOK_NOISE * errorFrom(u);
	if (seen > OUTLOOK_CUT) {
		return "declare";
	}
	return seen < -OUTLOOK_CUT ? "return" : "undecided";
};
