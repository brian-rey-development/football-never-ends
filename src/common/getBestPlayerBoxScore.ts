import { processPlayerStats } from "./processPlayerStats.ts";
import type { PlayerStatAttr } from "./types/playerFormat.ts";
import { orderBy } from "./utils.ts";

export const getBestPlayerBoxScore = <P extends object>(players: P[]) => {
	if (players.length === 0) {
		return;
	}

	const withFactors = (factors: [PlayerStatAttr, number][]) => {
		const stats = factors.map((factor) => factor[0]);

		const scores = players.map((p) => {
			const processedStats = processPlayerStats(p, stats);

			const components: [PlayerStatAttr, number][] = factors.map(
				([stat, weight]) => [stat, Number(processedStats[stat] ?? 0) * weight],
			);

			const score = components.reduce((sum, value) => sum + value[1], 0);
			return {
				components,
				p,
				processedStats,
				score,
			};
		});

		const best = orderBy(scores, "score", "desc")[0]!;

		const componentsSorted = orderBy(best.components, "1", "desc").slice(0, 3);

		const statTexts = [];
		for (const [stat, score] of componentsSorted) {
			if (score > 0) {
				statTexts.push(stat);
			}
		}

		// Sort to be same order as `factors` above
		const statTextsSorted = orderBy(
			statTexts,
			(stat) => factors.findIndex((row) => row[0] === stat),
			"asc",
		);

		return {
			p: best.p,
			processedStats: best.processedStats,
			statTexts: statTextsSorted,
		};
	};

	return (() => {
		// Based on fantasy points, with added stuff for defense too
		const defScale = 0.85;
		const factors: [PlayerStatAttr, number][] = [
			["pssYds", 1 / 25],
			["pssTD", 4],
			["rusYds", 1 / 10],
			["recYds", 1 / 10],
			["rusTD", 6],
			["recTD", 6],
			["prTD", 6],
			["krTD", 6],
			["defTckSolo", 1.5 * defScale],
			["defTckAst", 0.75 * defScale],
			["defTckLoss", 2 * defScale],
			["defSk", 4 * defScale],
			["defInt", 5 * defScale],
			["defFmbFrc", 4 * defScale],
			["defFmbRec", 4 * defScale],
			["defIntTD", 6 * defScale],
			["defFmbTD", 6 * defScale],
			["defSft", 2 * defScale],
			["defPssDef", 1.5 * defScale],
		];

		return withFactors(factors);
	})();
};
