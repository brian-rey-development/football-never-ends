import { clamp } from "@fne/kernel";
import { BUDGET_LEVEL_SCALE, MAX_LEVEL } from "@fne/football";
import { gauss } from "../../../common/random.ts";
import g from "../../util/g.ts";

// Inverse of levelToEffect
const effectToLevel = (effect: number) => {
	const x =
		effect > 0
			? Math.atanh(effect / BUDGET_LEVEL_SCALE)
			: effect / BUDGET_LEVEL_SCALE;
	return clamp(Math.round(((x + 1) * (MAX_LEVEL - 1)) / 3 + 1), 1, MAX_LEVEL);
};

// Scale popRank to between 1.1 and -1.1
const scalePopRank = (popRank: number) =>
	BUDGET_LEVEL_SCALE *
	((2 * (g.get("numActiveTeams") - popRank)) / (g.get("numActiveTeams") - 1) -
		1);

const defaultBudgetLevel = (popRank: number) => {
	const scaledRank = scalePopRank(popRank);

	// Add some randomness, 0.95 mean is so it doesn't overshoot the limits and get bounded too much
	const scaledRank2 = scaledRank * gauss(0.95, 0.2);

	// 0.98 factor is so the level doesn't blow up to infinity by hitting the limit exactly
	const scaledRank3 = clamp(
		scaledRank2,
		-BUDGET_LEVEL_SCALE * 0.98,
		BUDGET_LEVEL_SCALE * 0.98,
	);

	return effectToLevel(scaledRank3);
};

export default defaultBudgetLevel;
