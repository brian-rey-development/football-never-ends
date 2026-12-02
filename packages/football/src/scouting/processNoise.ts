import type { InjurySeverity } from "./injurySeverity.ts";
import { INJURY_RATINGS } from "../players/injuryRatings.ts";
import {
	INJURY_NOISE_TABLE,
	PROCESS_NOISE_FIRST_AGE,
	PROCESS_NOISE_TABLE,
} from "../generated/scoutingProcessNoiseTable.ts";

const FOOTBALL_GROUPS: Record<string, string> = {
	spd: "speed",
	endu: "endurance",
	thp: "power",
	tha: "power",
	kpw: "power",
	ppw: "power",
	stre: "base",
	bsc: "base",
};

// Ratings that age the same way share a group, and a rating that an injury can take points from is a group of its own, so the injury term only reaches the ratings it can change
export const getRatingGroup = (ratingKey: string) =>
	FOOTBALL_GROUPS[ratingKey] ?? "skill";

const classes = new Map<string, string>();

export const getVarianceClass = (ratingKey: string) => {
	let found = classes.get(ratingKey);
	if (found === undefined) {
		const group = getRatingGroup(ratingKey);
		found = INJURY_RATINGS.includes(ratingKey) ? `${group}+injury` : group;
		classes.set(ratingKey, found);
	}
	return found;
};

const INJURY_SUFFIX = "+injury";

const groupOf = (varianceClass: string) =>
	varianceClass.endsWith(INJURY_SUFFIX)
		? varianceClass.slice(0, -INJURY_SUFFIX.length)
		: varianceClass;

const TABLE: Record<string, readonly number[]> = PROCESS_NOISE_TABLE.football;

const INJURY_TABLE = INJURY_NOISE_TABLE.football;

const FIRST_AGE = PROCESS_NOISE_FIRST_AGE.football;

export const getProcessNoiseTables = () => ({
	table: TABLE,
	injury: INJURY_TABLE,
	firstAge: FIRST_AGE,
});

// Variance of the change in a rating of this class over the season that ends at this age, in rating points squared. Ages outside the measured range use the nearest measured age.
export const getAgeNoise = (varianceClass: string, age: number) => {
	const byAge = TABLE[groupOf(varianceClass)]!;
	const index = Math.min(byAge.length - 1, Math.max(0, age - FIRST_AGE));
	return byAge[index]!;
};

// What an injury adds to a rating it can take points from, keyed on the public severity label and never on the points actually lost
export const getInjuryNoise = (
	varianceClass: string,
	severity: InjurySeverity,
) => (varianceClass.endsWith(INJURY_SUFFIX) ? INJURY_TABLE[severity] : 0);

// Whether an injury of this public severity changes what a team can know of a rating, so one that does not need not be remembered
export const hasInjuryNoise = (severity: InjurySeverity) =>
	INJURY_TABLE[severity] > 0;
