import type { PlayerInjury } from "@fne/football";
import { clamp } from "@fne/kernel";
import g from "../../util/g.ts";
import type { InjuriesSetting } from "../../../common/types/gameAttributes.ts";
import { healthEffect } from "../../../common/budgetLevels.ts";
import { defaultInjuries } from "../../util/defaultInjuries.ts";
import { uniform } from "../../../common/random.ts";

let prevInjuries: InjuriesSetting | undefined;

let cumSums: number[] = [];

const buildCumSums = (injuries: InjuriesSetting) => {
	const sums: number[] = [];
	for (const [i, { frequency }] of injuries.entries()) {
		sums[i] = i > 0 ? frequency + sums[i - 1]! : frequency;
	}
	return sums;
};

const injury = (healthLevel: number): PlayerInjury => {
	const injuries = g.get("injuries") ?? defaultInjuries;

	if (injuries !== prevInjuries) {
		cumSums = buildCumSums(injuries);
		prevInjuries = injuries;
	}

	const rand = uniform(0, cumSums.at(-1)!);
	const i = cumSums.findIndex((cs) => cs >= rand);
	const gamesRemaining = Math.round(
		(1 + healthEffect(healthLevel)) * uniform(0.25, 1.75) * injuries[i]!.games,
	);

	return {
		type: injuries[i]!.name,
		gamesRemaining: clamp(gamesRemaining, 0, Infinity),
	};
};

export default injury;
