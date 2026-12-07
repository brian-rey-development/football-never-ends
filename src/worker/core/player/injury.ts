import type { PlayerInjury } from "@fne/football";
import { clamp, type Rng, uniformWith } from "@fne/kernel";
import g from "../../util/g.ts";
import type { InjuriesSetting } from "../../../common/types/gameAttributes.ts";
import { healthEffect } from "../../../common/budgetLevels.ts";
import { defaultInjuries } from "../../util/defaultInjuries.ts";

let prevInjuries: InjuriesSetting | undefined;

let cumSums: number[] = [];

const buildCumSums = (injuries: InjuriesSetting) => {
	const sums: number[] = [];
	for (const [i, { frequency }] of injuries.entries()) {
		sums[i] = i > 0 ? frequency + sums[i - 1]! : frequency;
	}
	return sums;
};

const pickInjury = (injuries: InjuriesSetting, rng: Rng) => {
	if (injuries !== prevInjuries) {
		cumSums = buildCumSums(injuries);
		prevInjuries = injuries;
	}

	const rand = uniformWith(rng, 0, cumSums.at(-1)!);
	return injuries[cumSums.findIndex((cs) => cs >= rand)]!;
};

const injury = (healthLevel: number, rng: Rng = Math.random): PlayerInjury => {
	const injuries = g.get("injuries") ?? defaultInjuries;
	const picked = pickInjury(injuries, rng);
	const gamesRemaining = Math.round(
		(1 + healthEffect(healthLevel)) *
			uniformWith(rng, 0.25, 1.75) *
			picked.games,
	);

	return {
		type: picked.name,
		gamesRemaining: clamp(gamesRemaining, 0, Infinity),
	};
};

export default injury;
