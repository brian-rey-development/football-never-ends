import {
	FormulaEvaluator,
	InvalidVariableError,
} from "../../util/FormulaEvaluator.ts";
import { showStatsByType } from "../../../common/awards.ts";
import type {
	Award,
	AwardInfoIndividual,
	Awards,
} from "../../../common/types/awards.ts";
import type { DistributiveOmit } from "../../../common/types/env.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import {
	AWARD_STATS_ALL,
	PLAYOFF_SERIES_AWARD_STATS_ALL,
	getPlayers,
	type FormulaVariableSets,
} from "./getPlayers.ts";
import g from "../../util/g.ts";

// Like showStatsByType but with a bit more
export const awardCandidateStats: Partial<
	Record<Award["showStats"], string[]>
> = {
	overall: ["keyStats", "av"],
	defense: ["defTck", "defSk", "defPssDef", "defInt", "av"],
	blocking: ["pbw", "pbwr", "rbw", "rbwr", "av"],
};

export const GP_FRACTION_NEEDED_FOR_MIP = 0.5; // Only used if ROUGH_MPG_NEEDED_FOR_MIP is undefined

export type Players = Awaited<ReturnType<typeof getPlayers>>["players"];
export type TeamInfos = Awaited<ReturnType<typeof getPlayers>>["teamInfos"];
export type AwardDef = GameAttributesLeague["awards"][number];
export type ExpandedAward = DistributiveOmit<
	Awards["awards"][number],
	"winner"
>;
export type Evaluate = ReturnType<FormulaEvaluators["getFormulaEvaluator"]>;
export type AwardStatRange =
	| NonNullable<AwardDef["statRange"]>
	| "regularSeason";

export const matchesStatRange = (
	ps: Players[number]["stats"][number],
	statRange: AwardStatRange,
) => {
	if (statRange === "regularSeason" && ps.playoffs !== false) {
		return false;
	}
	if (statRange === "playoffs" && ps.playoffs !== true) {
		return false;
	}
	if (statRange === "combined" && ps.playoffs !== "combined") {
		return false;
	}
	return true;
};

const filterBenchPlayers = (players: Players, award: AwardDef) => {
	const statRange = award.statRange ?? "regularSeason";

	// Handle case where GS is not available, which happens when loading historical stats
	if (
		players.some((p) => {
			const currentStats = p.currentStats[statRange];
			return currentStats && currentStats.gs > 0;
		})
	) {
		return players.filter((p) => {
			const currentStats = p.currentStats[statRange];
			return (
				currentStats &&
				(currentStats.gs === 0 || currentStats.gp / currentStats.gs > 2)
			);
		});
	}
	return players;
};

// Handle case where nobody has GP from a past season, like in a new league or with deleted data - then use draft year
const getFirstSeasonWithStats = (allPlayers: Players) => {
	let firstSeasonWithStats = Infinity;
	for (const p of allPlayers) {
		const row = p.stats[0];
		if (row && row.gp > 0 && row.season < firstSeasonWithStats) {
			firstSeasonWithStats = row.season;
		}
	}
	return firstSeasonWithStats;
};

const filterRookies = (
	allPlayers: Players,
	players: Players,
	season: number,
) => {
	const firstSeasonWithStats = getFirstSeasonWithStats(allPlayers);
	const seasonForRookieCheck = g.get("repeatSeason")?.startingSeason ?? season;

	return players.filter((p) => {
		if (p.draft.year < firstSeasonWithStats) {
			return p.draft.year === seasonForRookieCheck - 1;
		}

		// This means a player who sits out all regular season but then plays in the playoffs will be ineligible for ROY next year
		return p.stats.every(
			(row) => row.season >= seasonForRookieCheck || row.gp === 0,
		);
	});
};

type TeamGames = Record<number, { gp: number }>;

// Sanity check for minutes played - skip for playoffs or playoff series because it's always small
const playedEnoughLastYear = (
	p: Players[number],
	oldStats: Players[number]["stats"][number],
	statRange: AwardStatRange,
	teamInfos: TeamGames,
) => {
	if (statRange !== "regularSeason" && statRange !== "combined") {
		return true;
	}
	const tid = p.currentStats[statRange]?.tid ?? -1;
	const gp = teamInfos[tid]?.gp ?? 0;
	return !(oldStats.gp / gp < GP_FRACTION_NEEDED_FOR_MIP);
};

const isMipCandidate = (
	p: Players[number],
	statRange: AwardStatRange,
	season: number,
	teamInfos: TeamGames,
) => {
	// Too many second year players get picked, when it's expected for them to improve (undrafted and second round picks can still win)
	if (p.draft.year + 2 >= season && p.draft.round === 1) {
		return false;
	}

	// Must have stats last year!
	const oldStats = p.stats
		.filter((ps) => ps.season === season - 1 && matchesStatRange(ps, statRange))
		.at(-1);
	return !!oldStats && playedEnoughLastYear(p, oldStats, statRange, teamInfos);
};

const filterMipCandidates = (
	players: Players,
	award: AwardDef,
	season: number,
	teamInfos: TeamGames,
) => {
	const statRange = award.statRange ?? "regularSeason";
	return players.filter((p) => isMipCandidate(p, statRange, season, teamInfos));
};

export const filterPlayersForAward = (
	players: Players,
	award: AwardDef,
	season: number,
	teamInfos: TeamGames,
) => {
	let filtered = players;
	if (award.bench) {
		filtered = filterBenchPlayers(filtered, award);
	}
	if (award.rookie) {
		filtered = filterRookies(players, filtered, season);
	}
	if (award.mip) {
		filtered = filterMipCandidates(filtered, award, season, teamInfos);
	}
	return filtered;
};

// Show extra info if the error is about an invalid variable, when the variable would have been valid outside of a playoff series
const getInvalidVariablesErrorMessageVariablesPart = (
	error: Error,
	playoffSeriesAward: boolean,
) => {
	if (error instanceof InvalidVariableError && playoffSeriesAward) {
		const variables = error.invalidVariables;
		const variablesThatWouldHaveBeenValid = variables.filter((variable) =>
			AWARD_STATS_ALL.includes(variable),
		);
		if (variablesThatWouldHaveBeenValid.length > 0) {
			return `. ${variables.length === 1 ? "This variable is" : "These variables are"} available only for regular season, playoffs, or combined stat ranges, not for playoff seasons${variables.length === variablesThatWouldHaveBeenValid.length ? "" : `: ${variablesThatWouldHaveBeenValid.join(", ")}`}.`;
		}
	}
	return "";
};

const NESTED_VARIABLES = ["numWon", "numWonConsecutive"];

type FormulaVariables =
	| typeof AWARD_STATS_ALL
	| typeof PLAYOFF_SERIES_AWARD_STATS_ALL;

const newFormulaEvaluator = (formula: string, variables: FormulaVariables) =>
	new FormulaEvaluator(formula, variables, NESTED_VARIABLES);

const createFormulaEvaluator = (formula: string, playoffSeries: boolean) => {
	const variables = playoffSeries
		? PLAYOFF_SERIES_AWARD_STATS_ALL
		: AWARD_STATS_ALL;
	try {
		return {
			formulaEvaluator: newFormulaEvaluator(formula, variables),
			error: undefined,
		};
	} catch (error) {
		return {
			// At least render something
			formulaEvaluator: newFormulaEvaluator("0", variables),
			error: error as Error,
		};
	}
};

type RegisterFormulaParams = {
	award: GameAttributesLeague["awards"][number];
	formula: string;
	opoy: boolean;
	pos: string | undefined;
	type: "normal" | "playoffSeries";
};

// This checks all formulas for all awards, so we know any invalid formulas right away, we know what variables are used in all formulas, and we can easily dedupe
export class FormulaEvaluators {
	errorMessages: string[] | undefined;

	private formulaEvaluators: Record<
		// Need to store normal and playoffSeries separately, otherwise with the same formula it's possible one is valid and the other isn't, and we only know by running `new FormulaEvaluator()`
		"normal" | "playoffSeries",
		Record<string, FormulaEvaluator<string[], string[]>>
	> = {
		normal: {},
		playoffSeries: {},
	};

	variables: FormulaVariableSets;

	constructor(awards: GameAttributesLeague["awards"], extraStats: string[]) {
		this.variables = {
			normal: new Set<string>(extraStats),
			playoffSeries: new Set<string>(extraStats),
		};

		// Needed for bench awards
		this.variables.normal.add("gs");
		this.variables.normal.add("gp");

		for (const award of awards) {
			const type =
				typeof award.statRange === "number" ? "playoffSeries" : "normal";
			this.registerFormula({
				award,
				formula: award.formula,
				opoy: false,
				pos: undefined,
				type,
			});

			if (award.formulaByPos) {
				for (const [pos, formula] of Object.entries(award.formulaByPos)) {
					this.registerFormula({
						award,
						formula,
						opoy: false,
						pos,
						type,
					});
				}
			}

			if (award.numTeams === undefined && award.opoyFormula !== undefined) {
				this.registerFormula({
					award,
					formula: award.opoyFormula,
					opoy: true,
					pos: undefined,
					type,
				});
			}
		}
	}

	private recordFormulaError(
		{ award, formula, opoy, pos, type }: RegisterFormulaParams,
		error: Error,
	) {
		const posPart = pos ? `${pos} ` : "";
		const opoyPart = opoy ? `OPOY ` : "";
		const variablesPart = getInvalidVariablesErrorMessageVariablesPart(
			error,
			type === "playoffSeries",
		);

		this.errorMessages ??= [];
		this.errorMessages.push(
			`${award.shortName} ${posPart}${opoyPart}formula (${formula}): ${error.message}${variablesPart}`,
		);
	}

	private registerFormula(params: RegisterFormulaParams) {
		const { award, formula, type } = params;
		this.addShowStatsVariables(award, type);
		if (this.formulaEvaluators[type][formula]) {
			// Two awards have the same formula
			return;
		}

		const { formulaEvaluator, error } = createFormulaEvaluator(
			formula,
			type === "playoffSeries",
		);
		if (error) {
			this.recordFormulaError(params, error);
		}
		this.formulaEvaluators[type][formula] = formulaEvaluator;
		for (const variable of formulaEvaluator.usedVariables) {
			this.variables[type].add(variable);
		}
	}

	// Add variables from showStats, since we'll need those when assembling player objects. Kind of weird to put this logic here I know, but it's easiest, and that's all that FormulaEvaluator.variables is used for currently! Similar with extraStats. It would be slightly more efficient to pass in the showStats stats like extraStatRanges and extraStats, since they are only needed when award output is displayed, but it's not a big deal.
	// This needs to run before the dupe formula check because you could have two of the same formulas with different showStats!
	private addShowStatsVariables(
		award: GameAttributesLeague["awards"][number],
		type: keyof FormulaEvaluators["formulaEvaluators"],
	) {
		for (const stat of [
			...showStatsByType[award.showStats]!,
			...awardCandidateStats[award.showStats]!,
		]) {
			this.variables[type].add(stat);
		}
	}

	getFormulaEvaluator(
		formula: string,
		{ statRange }: Pick<AwardInfoIndividual, "statRange">,
	) {
		const type = typeof statRange === "number" ? "playoffSeries" : "normal";
		const formulaEvaluator = this.formulaEvaluators[type][formula];
		if (!formulaEvaluator) {
			throw new Error("Formula not registered");
		}

		return formulaEvaluator.evaluate.bind(formulaEvaluator);
	}
}
