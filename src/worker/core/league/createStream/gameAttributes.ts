import { PHASE } from "../../../../common/constants.ts";
import type { Conditions } from "../../../../common/types/env.ts";
import type {
	Conf,
	Div,
	GameAttributesLeague,
	GameAttributesLeagueWithHistory,
} from "../../../../common/types/gameAttributes.ts";
import helpers from "../../../util/helpers.ts";
import { wrapNewValueIfCurrentlyWrapped } from "../../../util/g.ts";
import { newLeagueGodModeLimits } from "../../../util/newLeagueGodModeLimits.ts";
import createGameAttributes from "../createGameAttributes.ts";
import type { TeamInfo } from "./types.ts";

export type GameAttributeOverrides = Partial<
	Omit<GameAttributesLeague, "confs" | "divs">
> & { confs: Conf[]; divs: Div[] };

type GameAttributesInput = Record<string, unknown>;

export const finalizeStartingSeason = (
	startingSeasonFromFile: number | undefined,
	startingSeasonFromInput: string | undefined,
) => {
	if (startingSeasonFromFile !== undefined) {
		return startingSeasonFromFile;
	}

	const fromInput = Number.parseInt(startingSeasonFromInput ?? "");
	return Number.isNaN(fromInput) ? new Date().getFullYear() : fromInput;
};

// The phase an override is made in, which is the phase that comes next when the league is between phases
const overridePhase = (finalized: GameAttributesInput) => {
	const phase =
		typeof finalized.phase === "number" ? finalized.phase : PHASE.PRESEASON;
	if (phase < 0 && finalized.nextPhase !== undefined) {
		return finalized.nextPhase as number;
	}
	return phase;
};

// If we're overriding a value with history, keep the history
const applyOverrides = (
	finalized: GameAttributesInput,
	overrides: GameAttributeOverrides,
	startingSeason: number,
) => {
	for (const key of helpers.keys(overrides)) {
		finalized[key] = wrapNewValueIfCurrentlyWrapped(
			finalized,
			key,
			overrides[key] as GameAttributesLeague[typeof key],
			{
				season: (finalized.season as number | undefined) ?? startingSeason,
				phase: overridePhase(finalized),
			},
		);
	}
};

// Some custom teams are so powerful that god mode counts as used from the start
const exceedsGodModeLimits = (teamInfos: TeamInfo[]) => {
	const limits = newLeagueGodModeLimits();
	return teamInfos.some(
		(t) =>
			t.pop > limits.pop ||
			(t.stadiumCapacity !== undefined &&
				t.stadiumCapacity > limits.stadiumCapacity),
	);
};

type FinalizeInput = {
	conditions?: Conditions;
	gameAttributes: GameAttributesInput;
	gameAttributeOverrides: GameAttributeOverrides;
	startingSeason: number;
	teamsCameFromFile: boolean;
	teamInfos: TeamInfo[];
	tid: number;
};

const withGodModeFlag = (
	input: FinalizeInput,
	finalized: GameAttributesInput,
) => {
	// Only for new leagues, not created from file
	if (!input.teamsCameFromFile && exceedsGodModeLimits(input.teamInfos)) {
		finalized.godModeInPast = true;
	}
	return finalized as Partial<GameAttributesLeagueWithHistory>;
};

export const finalizeGameAttributes = (input: FinalizeInput) => {
	const { startingSeason, teamInfos } = input;
	const finalized: GameAttributesInput = { ...input.gameAttributes };
	applyOverrides(finalized, input.gameAttributeOverrides, startingSeason);

	// Also mutates teamInfos
	return createGameAttributes(
		{
			gameAttributesInput: withGodModeFlag(input, finalized),
			startingSeason,
			teamInfos,
			userTid: input.tid,
		},
		input.conditions,
	);
};

/** Gives every team the average population, for the setting that equalizes regions. */
export const equalizeRegions = (teamInfos: TeamInfo[]) => {
	const totalPopulation = teamInfos.reduce((total, t) => total + t.pop, 0);
	const averagePopulation =
		Math.round((totalPopulation / teamInfos.length) * 100) / 100;

	for (const t of teamInfos) {
		t.pop = averagePopulation;

		const last = t.seasons?.at(-1);
		if (last) {
			last.pop = t.pop;
		}
	}
	return { averagePopulation, teamInfos: helpers.addPopRank(teamInfos) };
};
