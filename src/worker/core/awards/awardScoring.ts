import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";

import {
	GP_FRACTION_NEEDED_FOR_MIP,
	type Players,
	type TeamInfos,
	type AwardDef,
	type Evaluate,
	type AwardStatRange,
	matchesStatRange,
	FormulaEvaluators,
} from "./awardFilters.ts";

type CurrentStats = Players[number]["currentStats"][AwardStatRange];

type ScoreContext = {
	evaluate: Evaluate;
	season: number;
	teamInfos: TeamInfos;
};

type OldSeasonScoresParams = ScoreContext & {
	p: Players[number];
	statRange: Exclude<AwardStatRange, number>;
	currentStats: CurrentStats;
};

const isEligibleOldSeason = (
	ps: Players[number]["stats"][number],
	{ p, statRange, season, teamInfos }: OldSeasonScoresParams,
) => {
	if (ps.season >= season || !matchesStatRange(ps, statRange)) {
		return false;
	}

	// Check games played only for regularSeason or combined, otherwise there's just going to be very few stats regardless
	if (statRange !== "regularSeason" && statRange !== "combined") {
		return true;
	}

	const tid = p.currentStats[statRange]?.tid ?? -1;
	const gp = teamInfos[tid]?.gp ?? 0;

	// Must have played in half of team's games last year
	return ps.gp / gp >= GP_FRACTION_NEEDED_FOR_MIP;
};

const getOldSeasonScores = (params: OldSeasonScoresParams) =>
	params.p.stats
		.filter((ps) => isEligibleOldSeason(ps, params))
		.map((ps) => {
			// This is needed for numWon and some other things that are on currentStats but not raw stats rows - hacky and kind of incorrect, but probably nobody wants to be doing it anyway, so just don't error at least
			const mergedStats = { ...params.currentStats, ...ps };

			return params.evaluate(mergedStats);
		});

type MipScoreParams = ScoreContext & {
	p: Players[number];
	award: AwardDef;
	currentStats: CurrentStats;
	currentScore: number;
};

// Compare score to last season and max of all previous seasons
const getMipScore = (params: MipScoreParams) => {
	const { award, currentScore } = params;
	const statRange = award.statRange ?? "regularSeason";
	if (typeof statRange === "number") {
		throw new Error("mip not supported for playoff series award");
	}

	const oldSeasonScores = getOldSeasonScores({ ...params, statRange });
	const prevScore = oldSeasonScores.at(-1)!;

	// Include prevSeasonScore because the games played check could leave it out of oldSeasonScores
	const maxScore = Math.max(...oldSeasonScores);

	// Could be slightly more efficient by also reading/storing currentScore from p.scores for MIP, but in practice it'd probably be quite rare for that to matter.
	return 2 * currentScore - prevScore - maxScore;
};

type ScorePlayerParams = ScoreContext & {
	p: Players[number];
	award: AwardDef;
};

const scorePlayerForAward = (params: ScorePlayerParams) => {
	const { p, award, evaluate } = params;
	const currentStats = p.currentStats[award.statRange ?? "regularSeason"];

	if (currentStats) {
		const currentScore = evaluate(currentStats);

		p.scores[award.shortName] = award.mip
			? getMipScore({ ...params, currentStats, currentScore })
			: currentScore;
	}

	const score = p.scores[award.shortName];
	if (score === undefined || Number.isNaN(score)) {
		p.scores[award.shortName] = -Infinity;
	}
};

type ScorePlayersParams = {
	players: Players;
	awards: GameAttributesLeague["awards"];
	formulaEvaluators: FormulaEvaluators;
	season: number;
	teamInfos: TeamInfos;
};

export const scorePlayers = (params: ScorePlayersParams) => {
	const { players, awards, formulaEvaluators, season, teamInfos } = params;
	for (const p of players) {
		for (const award of awards) {
			const formula = award.formulaByPos?.[p.pos] ?? award.formula;

			// Used to skip based on award.formula or some hash of stuff that affects score (formula+statRange+mip) but I think it's not worth the complexity and as more features are added it'll just be a source of bugs. So now just assume shortName can be used to uniquely identify a score.
			const evaluate = formulaEvaluators.getFormulaEvaluator(formula, award);
			scorePlayerForAward({ p, award, evaluate, season, teamInfos });
		}
	}
};
