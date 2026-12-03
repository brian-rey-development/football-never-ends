import { clamp } from "@fne/kernel";
import { SALARY_CAP_SCALE } from "../../../../common/constants.ts";
import type { OwnerMood } from "../../../../common/types/messages.ts";
import type {
	OwnerObjective,
	OwnerPlan,
	OwnerTraits,
} from "../../../../common/executiveTypes.ts";
import { sdsFrom, weightOf } from "./traitScale.ts";

export type FanFavorite = { pid: number; name: string };

// What the owner knows when a season opens. strengthRank is the team's place among the active teams by roster strength, 1 being the strongest.
export type ObjectiveFacts = {
	numGames: number;
	numTeams: number;
	strengthRank: number;
	numPlayoffRounds: number;
	salaryCap: number;
	payroll: number;
	// Without a budget there is no payroll to hold and no profit to make
	budget: boolean;
	// Last season ended with the title or with every objective met
	raiseBar?: boolean;
	// An agreed rebuild ended last season
	afterRebuild?: boolean;
	// The player the fans would hate to lose, when the roster has one
	fanFavorite?: FanFavorite;
};

// What a season came to, in the units the objectives use. profit is in millions of dollars like a team season's profit, keptPids are the players still on the team.
export type SeasonResult = {
	won: number;
	playoffRoundsWon: number;
	payroll: number;
	profit: number;
	youngStarts: number;
	keptPids: readonly number[];
};

// Preseason strength predicts about 0.14 of winning percentage per standard deviation of team rank in the NFL
const WIN_PCT_PER_SD = 0.14;
// An owner sets the bar ten points of winning percentage, 1.7 wins in 17 games, under the forecast, so that a GM who gets what the roster is worth meets it more often than not and the mood has room for a bad year
const FORECAST_CUSHION_PCT = 0.1;
// Under one point of winning percentage per standard deviation of ambition, a tenth of a win in 17 games, because an ambitious owner shows in the weight of the goals and the playoffs asked and the mood is judged against this bar, so a higher one would fire ambitious owners' GMs for what the roster is
const AMBITION_PCT_PER_SD = 0.0075;
// No owner asks for fewer than 3 wins in 17 games, which is where the cushion under the forecast of a bad team ends, or more than a very good team's share
const MIN_WIN_PCT = 0.15;
const MAX_WIN_PCT = 0.8;
// The top 35 percent, eleven of 32 teams, is close to the 14 that reach the NFL playoffs, so an owner of one of them takes the playoffs for granted
const CONTENDER_SHARE = 0.35;
// An ambitious owner stretches to ask for the playoffs of a team in the top 45 percent, 14 of 32 like the NFL field, but not of a worse one, which no roster change in one offseason would carry there
const REACH_SHARE = 0.45;
// The top eighth, four teams of 32, can fairly be asked to win a playoff game
const ELITE_SHARE = 0.125;
// One standard deviation above the norm in ambition
const AMBITIOUS = 0.65;
// Two standard deviations above the norm in ambition, an owner who wants a title and not a playoff win
const TITLE_HUNGRY = 0.8;
// Only the top two teams of 32 are close enough to the title for an owner to ask for the final
const TITLE_RANK = 2;
// An owner of at least the norm in ambition wants more after a good year, and a single win is what an owner can ask without calling the last season luck
const RAISES_THE_BAR = 0.5;
const BAR_RAISE_WINS = 1;
// One standard deviation above the norm in frugality, below which an owner does not ask for a ceiling
const FRUGAL = 0.6;
// A frugal owner holds the payroll three percent of the cap lower for each standard deviation of frugality, about six million dollars on a 200 million cap
const CEILING_SLOPE = 0.03;
const MIN_CEILING_SHARE = 0.85;
// An owner never asks for a ceiling the team cannot sit under, so the ceiling clears the payroll by two percent of the cap, about four million dollars on a 200 million cap, enough for a free agent or two
const PAYROLL_SLACK = 0.02;
// Payroll is kept in thousands of dollars and the owner speaks in whole millions
const PAYROLL_STEP = 1000;
// Only an owner well past one standard deviation of frugality asks for a profit, and an ambitious one would rather spend it on the team
const PROFIT_FRUGALITY = 0.7;
const PROFIT_AMBITION_BELOW = 0.5;
// The profit the mood already treats as par for a team, in millions at the standard cap
const EXPECTED_PROFIT = 15;
// A frugal owner wants a tenth more than par for each standard deviation of frugality, about a million and a half dollars at the standard cap
const PROFIT_SLOPE = 0.1;
// One standard deviation above the norm in patience, an owner who prefers to watch the future play
const DEVELOPING = 0.65;
// A simulated 32 team league had a median of 6.2 starts a game by players of 24 or younger, 105 in 17 games, so an owner who asks for 6 a game asks for what half the league already has
const YOUNG_STARTS_PER_GAME = 6;
// Nearly one and a half standard deviations above the norm in involvement, an owner who gets attached to players
const ATTACHED = 0.7;
// Four goals is what a letter can say without turning into a list, and the trait goals are the first to go
const MAX_OBJECTIVES = 4;
// A missed or met objective moves the mood about an eighth of what a perfect season gives the wins component, so an owner who sets several goals can swing a season but one miss never decides it
export const OBJECTIVE_WEIGHT = 0.03;
// An owner who agreed to a rebuild asks for a fifth fewer wins, about two in 17 games, the gap between a team that sells veterans and one that keeps them
const REBUILD_WINS_SHARE = 0.8;

export const salaryCapFactor = (salaryCap: number) =>
	salaryCap / SALARY_CAP_SCALE;

export const expectedProfit = (salaryCap: number) =>
	EXPECTED_PROFIT * salaryCapFactor(salaryCap);

const rankSds = (rank: number, numTeams: number) =>
	numTeams <= 1
		? 0
		: ((numTeams + 1) / 2 - rank) / Math.sqrt((numTeams * numTeams - 1) / 12);

const forecastWins = (facts: ObjectiveFacts, owner: OwnerTraits) => {
	const pct =
		0.5 +
		WIN_PCT_PER_SD * rankSds(facts.strengthRank, facts.numTeams) -
		FORECAST_CUSHION_PCT +
		AMBITION_PCT_PER_SD * sdsFrom(owner.ambition);
	const bounded = clamp(pct, MIN_WIN_PCT, MAX_WIN_PCT);
	return Math.max(1, Math.round(facts.numGames * bounded));
};

const winsTarget = (
	facts: ObjectiveFacts,
	owner: OwnerTraits,
	plan: OwnerPlan | undefined,
) => {
	const base = forecastWins(facts, owner);
	if (plan === "rebuild") {
		return Math.max(1, Math.round(base * REBUILD_WINS_SHARE));
	}
	const raised = facts.raiseBar && owner.ambition >= RAISES_THE_BAR;
	const most = Math.round(facts.numGames * MAX_WIN_PCT);
	return raised ? Math.min(most, base + BAR_RAISE_WINS) : base;
};

const share = (facts: ObjectiveFacts) => facts.strengthRank / facts.numTeams;

// Rounds won, where 0 is a playoff spot and the league's rounds minus one is a place in the title game
const roundsAsked = (facts: ObjectiveFacts, owner: OwnerTraits) => {
	if (owner.ambition >= TITLE_HUNGRY && facts.strengthRank <= TITLE_RANK) {
		return facts.numPlayoffRounds - 1;
	}
	const wantsMore = owner.ambition >= AMBITIOUS && share(facts) <= ELITE_SHARE;
	return Math.min(wantsMore ? 1 : 0, facts.numPlayoffRounds);
};

const usualRounds = (
	facts: ObjectiveFacts,
	owner: OwnerTraits,
	plan: OwnerPlan | undefined,
): number | undefined => {
	const stretches = owner.ambition >= AMBITIOUS && share(facts) <= REACH_SHARE;
	if (share(facts) > CONTENDER_SHARE && !stretches && plan !== "contend") {
		return undefined;
	}
	return Math.max(0, roundsAsked(facts, owner));
};

// A rebuild is the one time an owner asks nothing of the playoffs, and the first season after it the owner always asks for a spot, because that is what the rebuild was for
const playoffTarget = (
	facts: ObjectiveFacts,
	owner: OwnerTraits,
	plan: OwnerPlan | undefined,
): OwnerObjective | undefined => {
	if (plan === "rebuild") {
		return undefined;
	}
	const usual = usualRounds(facts, owner, plan);
	if (usual === undefined && !facts.afterRebuild) {
		return undefined;
	}
	return {
		kind: "playoffRounds",
		target: usual ?? 0,
		...(facts.afterRebuild ? { afterRebuild: true } : {}),
	};
};

const payrollTarget = (
	facts: ObjectiveFacts,
	owner: OwnerTraits,
): OwnerObjective | undefined => {
	if (!facts.budget || owner.frugality < FRUGAL) {
		return undefined;
	}
	const room = Math.max(
		MIN_CEILING_SHARE,
		1 - CEILING_SLOPE * sdsFrom(owner.frugality),
	);
	const held = Math.max(
		facts.salaryCap * room,
		facts.payroll + PAYROLL_SLACK * facts.salaryCap,
	);
	return {
		kind: "payroll",
		target: Math.ceil(held / PAYROLL_STEP) * PAYROLL_STEP,
	};
};

const profitTarget = (
	facts: ObjectiveFacts,
	owner: OwnerTraits,
): OwnerObjective | undefined => {
	if (
		!facts.budget ||
		owner.frugality < PROFIT_FRUGALITY ||
		owner.ambition >= PROFIT_AMBITION_BELOW
	) {
		return undefined;
	}
	const wanted =
		expectedProfit(facts.salaryCap) *
		(1 + PROFIT_SLOPE * sdsFrom(owner.frugality));
	return { kind: "profit", target: Math.ceil(wanted) };
};

const youngStartsTarget = (
	facts: ObjectiveFacts,
	owner: OwnerTraits,
): OwnerObjective | undefined =>
	owner.patience >= DEVELOPING
		? {
				kind: "youngStarts",
				target: Math.round(YOUNG_STARTS_PER_GAME * facts.numGames),
			}
		: undefined;

const keepPlayerTarget = (
	facts: ObjectiveFacts,
	owner: OwnerTraits,
): OwnerObjective | undefined =>
	owner.involvement >= ATTACHED && facts.fanFavorite
		? { kind: "keepPlayer", ...facts.fanFavorite }
		: undefined;

// Up to four objectives in the order the owner cares, the wins every owner asks for, a playoff goal when the team or the owner calls for it, and then what the owner's traits ask. A ceiling never sits under the payroll the team already carries, since asking for what cannot be done would be no objective at all.
export const setObjectives = (
	facts: ObjectiveFacts,
	owner: OwnerTraits,
	plan?: OwnerPlan,
): OwnerObjective[] => {
	const wins: OwnerObjective = {
		kind: "wins",
		target: winsTarget(facts, owner, plan),
	};
	return [
		wins,
		playoffTarget(facts, owner, plan),
		payrollTarget(facts, owner),
		profitTarget(facts, owner),
		youngStartsTarget(facts, owner),
		keepPlayerTarget(facts, owner),
	]
		.filter((objective): objective is OwnerObjective => objective !== undefined)
		.slice(0, MAX_OBJECTIVES);
};

type Figures = { met: boolean; actual?: number };

// Whether a goal was reached and the season's figure in the goal's unit, a kept player having no figure
const figuresOf = (objective: OwnerObjective, r: SeasonResult): Figures => {
	switch (objective.kind) {
		case "wins":
			return { met: r.won >= objective.target, actual: r.won };
		case "playoffRounds":
			return {
				met: r.playoffRoundsWon >= objective.target,
				actual: r.playoffRoundsWon,
			};
		case "payroll":
			return { met: r.payroll <= objective.target, actual: r.payroll };
		case "profit":
			return { met: r.profit >= objective.target, actual: r.profit };
		case "youngStarts":
			return { met: r.youngStarts >= objective.target, actual: r.youngStarts };
		case "keepPlayer":
			return { met: r.keptPids.includes(objective.pid) };
	}
};

export const judgeObjectives = (
	objectives: readonly OwnerObjective[],
	result: SeasonResult,
): OwnerObjective[] =>
	objectives.map((objective) => ({
		...objective,
		...figuresOf(objective, result),
	}));

// The season ended with every goal reached, which only counts when there were goals
export const metEveryObjective = (objectives: readonly OwnerObjective[]) =>
	objectives.length > 0 && objectives.every((o) => o.met === true);

const sign = (objective: OwnerObjective) =>
	objective.met === undefined ? 0 : objective.met ? 1 : -1;

type Trait = Exclude<keyof OwnerTraits, "version">;

// Each objective lands in the mood component it is about and is weighed by the trait that makes the owner care about it. A goal for young starts is a patient owner's, one for a favorite player an involved owner's.
const LANDING = {
	wins: ["wins", "ambition"],
	playoffRounds: ["playoffs", "ambition"],
	payroll: ["money", "frugality"],
	profit: ["money", "frugality"],
	youngStarts: ["wins", "patience"],
	keepPlayer: ["wins", "involvement"],
} as const satisfies Record<
	OwnerObjective["kind"],
	readonly [keyof OwnerMood, Trait]
>;

// A trait far from the norm cannot make one goal count for more than this many norm owners' worth, so a very ambitious owner is harder to please but never ruled by single goals
const MAX_TRAIT_WEIGHT = 1.4;

export const objectiveDeltas = (
	judged: readonly OwnerObjective[],
	owner: OwnerTraits,
): OwnerMood => {
	const deltas: OwnerMood = { wins: 0, playoffs: 0, money: 0 };
	for (const objective of judged) {
		const [component, trait] = LANDING[objective.kind];
		deltas[component] +=
			OBJECTIVE_WEIGHT *
			sign(objective) *
			Math.min(MAX_TRAIT_WEIGHT, weightOf(owner[trait]));
	}
	return deltas;
};
