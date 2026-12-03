import type { GameSimSettings } from "@fne/football/sim";
import { PHASE } from "../../../common/constants.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import g from "../../util/g.ts";

type Read = typeof g.get;

export type LeagueOverrides = Partial<GameAttributesLeague>;

// A key in the overrides wins over the league's value, so college can play under its own rules without touching g
const readWith =
	(overrides: LeagueOverrides): Read =>
	(key, season) =>
		Object.hasOwn(overrides, key)
			? (overrides[key] as GameAttributesLeague[typeof key])
			: g.get(key, season);

const playoffRules = (read: Read) => ({
	overtimeLength: read("overtimeLengthPlayoffs") ?? read("overtimeLength"),
	overtimeType: read("footballOvertimePlayoffs", "current"),
	maxOvertimes: read("maxOvertimesPlayoffs", "current") ?? Infinity,
	shootoutRounds: read("shootoutRoundsPlayoffs", "current"),
});

const seasonRules = (read: Read) => ({
	overtimeLength: read("overtimeLength"),
	overtimeType: read("footballOvertime", "current"),
	maxOvertimes: read("maxOvertimes", "current") ?? Infinity,
	shootoutRounds: read("shootoutRounds", "current"),
});

const tuning = (read: Read) => ({
	passFactor: read("passFactor"),
	passYdsFactor: read("passYdsFactor"),
	rushYdsFactor: read("rushYdsFactor"),
	completionFactor: read("completionFactor"),
	scrambleFactor: read("scrambleFactor"),
	sackFactor: read("sackFactor"),
	intFactor: read("intFactor"),
	fumbleFactor: read("fumbleFactor"),
	foulRateFactor: read("foulRateFactor"),
	fgAccuracyFactor: read("fgAccuracyFactor"),
	fourthDownFactor: read("fourthDownFactor"),
	onsideFactor: read("onsideFactor"),
	onsideRecoveryFactor: read("onsideRecoveryFactor"),
});

// Read once per game, from the league with any overrides on top
export const gameSimSettings = (
	overrides: LeagueOverrides = {},
): GameSimSettings => {
	const read = readWith(overrides);
	return {
		numPeriods: read("numPeriods"),
		quarterLength: read("quarterLength"),
		...(read("phase") === PHASE.PLAYOFFS
			? playoffRules(read)
			: seasonRules(read)),
		twoPointConversions: read("twoPointConversions"),
		scrimmageTouchbackKickoff: read("scrimmageTouchbackKickoff"),
		homeCourtAdvantage: read("homeCourtAdvantage"),
		pace: read("pace"),
		...tuning(read),
		lid: read("lid"),
		season: read("season"),
	};
};
