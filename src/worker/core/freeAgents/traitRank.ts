import type { PositionGroup } from "../../../common/executiveTypes.ts";
import type { Team } from "../../../common/types/team.ts";
import { ageFactor, applyIfPositive } from "../executive/index.ts";
import type { TeamTraits } from "../executive/index.ts";

export const FA_REFERENCE_AGE = 27;

// A contending team leans to the older free agent and a rebuilding one to the younger, per year of age in log units, on top of what its GM's traits already do
export const STRATEGY_FA_AGE_LOG_STEP = 0.06;

// Most free agents add nothing to the team's rating and tie at zero, where the team's own value of them decides. This is the lean of that value, per year of age in log units.
export const STRATEGY_FILL_AGE_LOG_STEP = 0.012;

type Strategy = Team["strategy"] | undefined;

const signOf = (strategy: Strategy) => {
	if (strategy === "contending") {
		return 1;
	}
	return strategy === "rebuilding" ? -1 : 0;
};

const strategyAgeLogStep = (strategy: Strategy) =>
	signOf(strategy) * STRATEGY_FA_AGE_LOG_STEP;

// The value a club orders free agents by before it looks at what each adds to the team
export const fillRank = (value: number, age: number, strategy: Strategy) =>
	applyIfPositive(
		value,
		ageFactor(
			signOf(strategy) * STRATEGY_FILL_AGE_LOG_STEP,
			age,
			FA_REFERENCE_AGE,
		),
	);

const PRICE_REFERENCE_FRACTION = 0.01;

const priceFactor = (amount: number, cap: number, exponent: number) =>
	exponent === 0 || amount <= 0 || cap <= 0
		? 1
		: (amount / (PRICE_REFERENCE_FRACTION * cap)) ** -exponent;

// Scales only a positive ovr difference, because a negative one multiplied by a bigger weight would sort a worse signing higher. strategy is only given in football, and it moves the rank of a team with no GM too.
export const leanRank = (
	diff: number,
	p: { group: PositionGroup | undefined; age: number },
	amount: number,
	cap: number,
	team: TeamTraits | undefined,
	strategy?: Team["strategy"],
): number => {
	const strategyStep = strategyAgeLogStep(strategy);
	if (team === undefined) {
		return strategyStep === 0
			? diff
			: applyIfPositive(diff, ageFactor(strategyStep, p.age, FA_REFERENCE_AGE));
	}
	const { knobs } = team;
	const position = p.group === undefined ? 1 : knobs.faPositionWeight[p.group];
	const age = ageFactor(
		knobs.faAgeLogStep + strategyStep,
		p.age,
		FA_REFERENCE_AGE,
	);
	const price = priceFactor(amount, cap, knobs.faPriceExponent);
	return applyIfPositive(diff, position * age * price);
};
