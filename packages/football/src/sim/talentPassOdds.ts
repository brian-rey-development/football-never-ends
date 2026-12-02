import { clamp, type RangeTuple } from "@fne/kernel";
import { boundedLogit } from "./situation.ts";

export type OffenseComposites = {
	receiving: number;
	passBlocking: number;
	rushing: number;
	runBlocking: number;
};

export type DefenseComposites = {
	passRushing: number;
	passCoverage: number;
	runStopping: number;
};

// Symmetric around NEUTRAL_TALENT_PASS_ODDS in talentAnchor.ts, so a team as far above average as another is below gets the same size of shift
export const MIN_TALENT_PASS_ODDS = 0.47;
export const MAX_TALENT_PASS_ODDS = 0.77;

const QB_WEIGHT = 5;
const PASSING_WEIGHT_SUM = QB_WEIGHT + 2;
const DEFENSE_WEIGHT = 0.25;
const PASS_VERSUS_RUSH_WEIGHT = 1.5;
const PASSING_SCALE = 1.075;
const RUSHING_SCALE = 0.925;

const RESCALED_LOW = 0.25;
const RESCALED_SPAN = 0.5;

const OFFENSE_PASSING_RANGE: RangeTuple = [0.45, 0.7];
const OFFENSE_RUSHING_RANGE: RangeTuple = [0.5, 0.7];
const DEFENSE_PASSING_RANGE: RangeTuple = [0.4, 0.65];
const DEFENSE_RUSHING_RANGE: RangeTuple = [0.4, 0.6];

// Maps the typical span of a composite rating onto 0.25 to 0.75
const rescale = (value: number, [low, high]: RangeTuple) =>
	clamp(RESCALED_LOW + (RESCALED_SPAN * (value - low)) / (high - low), 0, 1);

const tendency = (scale: number, offense: number, defense: number) =>
	scale * clamp(offense - DEFENSE_WEIGHT * defense, 0, 1);

// Pass tendency from team talent alone. qbFactor is the quarterback's rating from 0 to 1, or undefined when the formation has no quarterback
export const talentPassOdds = ({
	qbFactor,
	offense,
	defense,
	neutral,
}: {
	qbFactor: number | undefined;
	offense: OffenseComposites;
	defense: DefenseComposites;
	neutral: number;
}) => {
	const passingSkill =
		qbFactor === undefined
			? 0
			: (QB_WEIGHT * qbFactor + offense.receiving + offense.passBlocking) /
				PASSING_WEIGHT_SUM;
	const passing = tendency(
		PASSING_SCALE,
		rescale(passingSkill, OFFENSE_PASSING_RANGE),
		rescale(
			(defense.passRushing + defense.passCoverage) / 2,
			DEFENSE_PASSING_RANGE,
		),
	);
	const rushing = tendency(
		RUSHING_SCALE,
		rescale((offense.rushing + offense.runBlocking) / 2, OFFENSE_RUSHING_RANGE),
		rescale(defense.runStopping, DEFENSE_RUSHING_RANGE),
	);
	if (passing <= 0 && rushing <= 0) {
		return neutral;
	}
	return clamp(
		(PASS_VERSUS_RUSH_WEIGHT * passing) /
			(PASS_VERSUS_RUSH_WEIGHT * passing + rushing),
		MIN_TALENT_PASS_ODDS,
		MAX_TALENT_PASS_ODDS,
	);
};

export const talentShift = ({
	talentPassOdds,
	neutralPassOdds,
	weight,
	maxShift,
}: {
	talentPassOdds: number;
	neutralPassOdds: number;
	weight: number;
	maxShift: number;
}) => {
	const raw =
		weight * (boundedLogit(talentPassOdds) - boundedLogit(neutralPassOdds));
	return clamp(raw, -maxShift, maxShift);
};
