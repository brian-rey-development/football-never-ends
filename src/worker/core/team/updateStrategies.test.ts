import "fake-indexeddb/auto";
import { afterEach, assert, beforeEach, describe, test, vi } from "vitest";
import { RATINGS } from "@fne/football";
import type { Team } from "../../../common/types/team.ts";
import { makeGm, withTraits } from "../../../test/gmFixtures.ts";
import { resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { setTraitMode } from "../executive/testing/switches.ts";
import { MIN_STRATEGY_DWELL } from "./strategyScore.ts";
import updateStrategies from "./updateStrategies.ts";
import develop from "../player/develop.ts";
import * as playerFormat from "../player/format/index.ts";
import playerGenerate from "../player/generate.ts";
import updateValues from "../player/updateValues.ts";
import teamGenerate from "./generate.ts";
import genSeasonRow from "./genSeasonRow.ts";

type Strategy = Team["strategy"];
type FormatAllResult = Awaited<ReturnType<typeof playerFormat.formatAll>>;

const NUM_GAMES = 16;
const WON = NUM_GAMES / 2;
const AGE_NEUTRAL = 26;
const SCORE_TO_AGE = 5;
const YOUNG_AGE = 24;
const GREAT_RATING = 95;
const POOR_RATING = 30;
const OVR_MEAN = 48;
const OVR_STD = 11;

// Score is 5 * (26 - age) when wins sit at the midpoint and nothing changed
const ageForScore = (score: number) => AGE_NEUTRAL - score / SCORE_TO_AGE;

type Case = {
	score: number;
	start: Strategy;
	winNow?: number;
	won?: number;
	tied?: number;
	since?: number;
};

const setup = async (cases: Case[]) => {
	const teams = helpers
		.getTeamsDefault()
		.slice(0, cases.length)
		.map((t, tid) => ({
			...teamGenerate({ ...t, tid }),
			strategy: cases[tid]!.start,
			strategySince: cases[tid]!.since,
		}));
	const teamSeasons = teams.map((t) => ({
		...genSeasonRow(t),
		won: cases[t.tid]!.won ?? WON,
		tied: cases[t.tid]!.tied ?? 0,
	}));
	const executives = cases.flatMap(({ winNow }, tid) =>
		winNow === undefined
			? []
			: [makeGm({ eid: tid + 1, tid, traits: withTraits({ winNow }) })],
	);
	await resetCache({ teams, teamSeasons, executives });
	vi.spyOn(playerFormat, "formatAll").mockImplementation(
		(_players, options) => {
			const age = ageForScore(cases[options.tid!]!.score);
			const rows = [
				{ age, value: 0, contract: { exp: 0, amount: 0 }, stats: { min: 1 } },
			];
			return Promise.resolve(rows as unknown as FormatAllResult);
		},
	);
};

const run = async () => {
	await updateStrategies();
	const teams = await idb.cache.teams.getAll();
	return teams.map((t) => t.strategy);
};

beforeEach(() => {
	resetG();
	g.setWithoutSavingToDB("numGames", NUM_GAMES);
});

afterEach(() => {
	setTraitMode("drawn");
	vi.restoreAllMocks();
});

const SCORES = [25, 15, -15, -25];

describe("updateStrategies", () => {
	test("no traits behaves as today", async () => {
		await setup(SCORES.map((score) => ({ score, start: "rebuilding" })));
		assert.deepStrictEqual(await run(), [
			"contending",
			"rebuilding",
			"rebuilding",
			"rebuilding",
		]);
		await setup(SCORES.map((score) => ({ score, start: "contending" })));
		assert.deepStrictEqual(await run(), [
			"contending",
			"contending",
			"contending",
			"rebuilding",
		]);
	});

	test("neutral knobs equal no knobs", async () => {
		const cases = SCORES.map((score) => ({
			score,
			start: "rebuilding" as const,
		}));
		await setup(cases);
		const withoutGms = await run();
		await setup(cases.map((c) => ({ ...c, winNow: 0.5 })));
		assert.deepStrictEqual(await run(), withoutGms);
		setTraitMode("neutral");
		await setup(cases.map((c) => ({ ...c, winNow: 0.9 })));
		assert.deepStrictEqual(await run(), withoutGms);
	});

	test("neutral knobs write the same teams as no knobs", async () => {
		const cases = SCORES.map((score) => ({
			score,
			start: "contending" as const,
		}));
		await setup(cases);
		const put = vi.spyOn(idb.cache.teams, "put");
		await updateStrategies();
		const withoutGms = put.mock.calls.map(([t]) => t.tid);
		await setup(cases.map((c) => ({ ...c, winNow: 0.5 })));
		const putNeutral = vi.spyOn(idb.cache.teams, "put");
		await updateStrategies();
		assert.deepStrictEqual(
			putNeutral.mock.calls.map(([t]) => t.tid),
			withoutGms,
		);
	});

	test("win-now contends sooner and stays longer", async () => {
		await setup([
			{ score: 15, start: "rebuilding", winNow: 1 },
			{ score: -25, start: "contending", winNow: 1 },
			{ score: 25, start: "rebuilding", winNow: 0 },
			{ score: -15, start: "contending", winNow: 0 },
		]);
		assert.deepStrictEqual(await run(), [
			"contending",
			"contending",
			"rebuilding",
			"rebuilding",
		]);
	});

	test("a football record crosses the threshold on its own", async () => {
		const flat = { score: 0, start: "rebuilding" as const };
		await setup([
			{ ...flat, won: 13 },
			{ ...flat, won: 10 },
			{ score: 0, start: "contending", won: 3 },
			{ score: 0, start: "contending", won: 6 },
		]);
		assert.deepStrictEqual(await run(), [
			"contending",
			"rebuilding",
			"rebuilding",
			"contending",
		]);
	});

	test("a tie is half a win", async () => {
		const flat = { score: 0, start: "rebuilding" as const };
		await setup([
			{ ...flat, won: 11, tied: 2 },
			{ ...flat, won: 11 },
		]);
		assert.deepStrictEqual(await run(), ["contending", "rebuilding"]);
	});

	test("a team that changed direction holds it for the dwell, then is free again", async () => {
		const season = g.get("season");
		const cases = (since: number | undefined): Case[] => [
			{ score: 25, start: "rebuilding", since },
			{ score: -25, start: "contending", since },
		];
		await setup(cases(season - 1));
		assert.deepStrictEqual(await run(), ["rebuilding", "contending"]);
		await setup(cases(season - MIN_STRATEGY_DWELL));
		assert.deepStrictEqual(await run(), ["contending", "rebuilding"]);
		await setup(cases(undefined));
		assert.deepStrictEqual(await run(), ["contending", "rebuilding"]);
	});

	test("a change of direction is dated, and a team that holds is not", async () => {
		const season = g.get("season");
		await setup([
			{ score: 25, start: "rebuilding" },
			{ score: -25, start: "rebuilding" },
		]);
		await updateStrategies();
		const teams = await idb.cache.teams.getAll();
		assert.deepStrictEqual(
			teams.map((t) => t.strategySince),
			[season, undefined],
		);
	});

	test("age counts against the league, so an old league does not rebuild as one", async () => {
		await setup(
			[-30, -30, -30, -30].map((score) => ({
				score,
				start: "contending" as const,
			})),
		);
		assert.deepStrictEqual(await run(), [
			"contending",
			"contending",
			"contending",
			"contending",
		]);
	});

	test("a young star is counted by what the team's scouting says, not by his listed value", async () => {
		const season = g.get("season");
		const listed = (pid: number, value: number) => ({
			pid,
			age: YOUNG_AGE,
			value,
			contract: { exp: season + 1, amount: 1 },
			stats: { min: 1 },
		});
		// One on each team, so both carry the same payroll into next season
		const makeRaw = async (rating: number, tid: number) => {
			const raw = playerGenerate(tid, YOUNG_AGE, season - 2, true);
			const row = raw.ratings.at(-1)! as unknown as Record<string, number>;
			for (const key of RATINGS) {
				row[key] = rating;
			}
			develop(raw, 0);
			await updateValues(raw);
			return { ...raw, pid: tid + 1 };
		};
		const template = playerGenerate(0, YOUNG_AGE, season - 2, true);
		const strategyWith = async (rating: number, listedValue: number) => {
			await setup([
				{ score: 0, start: "rebuilding", won: 11 },
				{ score: 0, start: "rebuilding", won: 6 },
			]);
			for (const tid of [0, 1]) {
				const raw = await makeRaw(rating, tid);
				raw.contracts = structuredClone(template.contracts);
				await idb.cache.players.put(raw);
			}
			vi.spyOn(playerFormat, "formatAll").mockImplementation(
				(_players, options) =>
					Promise.resolve([
						listed(options.tid === 0 ? 1 : 2, listedValue),
					] as unknown as FormatAllResult),
			);
			// The league's rating scale, which two players alone would set to themselves
			local.playerOvrMean = OVR_MEAN;
			local.playerOvrStd = OVR_STD;
			local.playerOvrMeanStdStale = false;
			return (await run())[0];
		};
		assert.strictEqual(await strategyWith(GREAT_RATING, 40), "contending");
		assert.strictEqual(await strategyWith(POOR_RATING, 90), "rebuilding");
	});
});
