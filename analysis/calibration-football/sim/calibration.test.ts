import { makeSeededRandom } from "@fne/kernel";
import { afterAll, beforeAll, describe, test } from "vitest";
import { compare } from "../compare.ts";
import { compute } from "../metrics.ts";
import { renderReport, renderTextReport } from "../report.ts";
import { parseTargets } from "../targets.ts";
import {
	envFlag,
	envInteger,
	envVar,
	fileUrl,
	readText,
	writeText,
} from "../../../src/test/engine/calibrationNode.ts";
import { computeRatingLinks, simOnlyRows } from "./calibrationRatings.ts";
import { simulate } from "./calibrationSim.ts";

const DEFAULT_GAMES = 2000;
const DEFAULT_SEED = 1;
const TEST_TIMEOUT_MS = 2 * 60 * 60 * 1000;
const ANALYSIS_DIR = "../";
const TARGETS_URL = new URL(`${ANALYSIS_DIR}targets.json`, import.meta.url);
const REPORT_URL = new URL(`${ANALYSIS_DIR}report.html`, import.meta.url);

const getGameCount = () => {
	const games = envInteger("CALIBRATE_GAMES") ?? DEFAULT_GAMES;
	if (games <= 0) {
		throw new Error(`CALIBRATE_GAMES must be positive, got ${games}`);
	}
	return games;
};

const originalRandom = Math.random;

describe.skipIf(!envFlag("CALIBRATE"))("football calibration", () => {
	beforeAll(() => {
		Math.random = makeSeededRandom(
			envInteger("CALIBRATE_SEED") ?? DEFAULT_SEED,
		);
	});

	afterAll(() => {
		Math.random = originalRandom;
	});

	test(
		"compare simulated play-by-play with NFL targets",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const targets = parseTargets(JSON.parse(await readText(TARGETS_URL)));
			const games = getGameCount();
			const data = await simulate(games);
			const results = compute(data);
			const comparisons = compare(results, targets);
			const ratingLinks = computeRatingLinks(data.plays, data.ratings);
			const simOnly = simOnlyRows(data.rosterGames);
			console.log(
				`\n${renderTextReport({ comparisons, ratingLinks, simOnly })}\n`,
			);
			await writeText(
				REPORT_URL,
				renderReport({
					comparisons,
					simGames: games,
					targets,
					ratingLinks,
					simOnly,
				}),
			);
			const resultsPath = envVar("CALIBRATE_RESULTS");
			if (resultsPath !== undefined) {
				await writeText(fileUrl(resultsPath), JSON.stringify(results));
			}
		},
	);
});
