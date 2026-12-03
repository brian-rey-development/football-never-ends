import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PHASE } from "../common/constants.ts";
import { envFlag } from "./engine/calibrationNode.ts";
import {
	aheadStatus,
	type Channel,
	setChannel,
} from "../worker/core/college/runtime/ahead.ts";
import { closeSeason } from "../worker/core/college/runtime/closeSeason.ts";
import { serveCompute } from "../worker/core/college/runtime/compute.ts";
import { commitPending, discardPending } from "../worker/core/college/io/db.ts";
import { draftContextFor } from "../worker/core/college/io/draftContext.ts";
import {
	OFFSEASON_STEPS,
	runOffseasonUntil,
} from "../worker/core/college/runtime/offseason.ts";
import { SEASON_WEEKS } from "@fne/college";
import { projectedValues } from "../worker/core/college/io/projection.ts";
import {
	revealNextWeek,
	warmDraftClass,
	warmSeason,
} from "../worker/core/college/runtime/reveal.ts";
import { breathe } from "../worker/core/college/runtime/runs.ts";
import {
	loadSeasonInput,
	simulateSeason,
} from "../worker/core/college/runtime/season.ts";
import { buildWorld } from "../worker/core/college/runtime/world.ts";
import g from "../worker/util/g.ts";
import local from "../worker/util/local.ts";
import { loadNames } from "../worker/util/loadNames.ts";
import { closeFakeLeague, openFakeLeague } from "./fakeLeague.ts";
import { resetCache } from "./helpers.ts";

const LID = 7841;
const SEASON = 2026;
const LEAGUE_SEED = 20261205;
const TIMEOUT = 600_000;
const CLASSES_AHEAD = 3;

const LONG_SILENCE_MS = 600_000;

// Milliseconds on one core in Node on a quiet machine, loose enough that only a change that makes one of them much slower fails here. Under a heavy load from other processes they do not hold.
const BUDGET_MS = {
	season: 6000,
	offseason: 3000,
	heldWeek: 10,
	phaseChange: 450,
};

const LABEL = {
	heldWeek: "reveal, a week the worker played",
	close: "close a season",
	context: "draft context",
	depart: "offseason: depart",
};

const timings = new Map<string, number>();

const timed = async <T>(label: string, work: () => T | Promise<T>) => {
	const started = performance.now();
	const result = await work();
	timings.set(label, performance.now() - started);
	return result;
};

const median = (values: number[]) =>
	[...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

const total = (prefix: string) =>
	[...timings]
		.filter(([label]) => label.startsWith(prefix))
		.reduce((sum, [, ms]) => sum + ms, 0);

// A worker on the same thread, with messages copied and delivered in a later task as a real channel does
const connect = () => {
	const channel: Channel = {
		post: (request) => setTimeout(() => serve(structuredClone(request)), 0),
		close: () => {},
	};
	const serve = serveCompute((reply) =>
		setTimeout(() => receive(structuredClone(reply)), 0),
	);
	const receive = setChannel(channel, { silenceMs: LONG_SILENCE_MS });
};

// The next season with every week played ahead before the first is asked for, which is what a pro day finds when the worker had time
const revealHeldSeason = async () => {
	connect();
	await timed("worker: a season played ahead", async () => {
		await warmSeason(SEASON + 1);
		while (aheadStatus().weeksWaiting < SEASON_WEEKS) {
			await breathe();
		}
	});
	const weeks: number[] = [];
	for (let week = 1; week <= SEASON_WEEKS; week++) {
		const started = performance.now();
		await revealNextWeek(SEASON + 1);
		weeks.push(performance.now() - started);
	}
	timings.set(LABEL.heldWeek, median(weeks));
	timings.set("reveal, slowest week the worker played", Math.max(...weeks));
	setChannel(undefined);
};

const revealSeason = async () => {
	const weeks: number[] = [];
	for (let week = 1; week <= SEASON_WEEKS; week++) {
		const started = performance.now();
		await revealNextWeek(SEASON);
		weeks.push(performance.now() - started);
	}
	timings.set("reveal, first week of a session", weeks[0]!);
	timings.set("reveal, a later week (median)", median(weeks.slice(1)));
	timings.set("reveal, slowest later week", Math.max(...weeks.slice(1)));
};

const runOffseasonSteps = async () => {
	const draft = await timed(LABEL.context, () => draftContextFor(SEASON));
	for (const [index, name] of OFFSEASON_STEPS.entries()) {
		await timed(`offseason: ${name}`, () =>
			runOffseasonUntil(SEASON, index + 1, { draft }),
		);
	}
};

const classesAhead = () =>
	Array.from({ length: CLASSES_AHEAD }, (_, i) => SEASON + 1 + i);

const report = () => {
	const rows = [...timings].map(
		([label, ms]) => `${label.padEnd(36)} ${ms.toFixed(1).padStart(9)} ms`,
	);
	console.log(`college budgets\n${rows.join("\n")}`);
};

describe.runIf(envFlag("COLLEGE_SIM"))("college budgets", () => {
	beforeAll(async () => {
		await openFakeLeague(LID);
		await resetCache({});
		local.playerBioInfo = await loadNames();
		g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
		g.setWithoutSavingToDB("collegeLeague", true);
		g.setWithoutSavingToDB("season", SEASON);
		g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
		await timed("build a world", () => buildWorld(SEASON));
		await timed("save a new world", commitPending);
		const input = await timed("read a season input", () =>
			loadSeasonInput(SEASON),
		);
		await timed("season: games in memory", () => simulateSeason(input));
		await revealSeason();
		await timed("draft class read ahead (background)", () =>
			warmDraftClass(SEASON),
		);
		g.setWithoutSavingToDB("phase", PHASE.DRAFT_LOTTERY);
		await timed("save a played season", commitPending);
		await timed(LABEL.close, () => closeSeason(SEASON));
		await runOffseasonSteps();
		await timed("save an offseason", commitPending);
		g.setWithoutSavingToDB("phase", PHASE.DRAFT);
		await timed("projection, three classes", () =>
			projectedValues(classesAhead()),
		);
		await timed("projection, asked again", () =>
			projectedValues(classesAhead()),
		);
		g.setWithoutSavingToDB("season", SEASON + 1);
		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		await revealHeldSeason();
		report();
	}, TIMEOUT);

	afterAll(() => {
		discardPending();
		closeFakeLeague();
	});

	test("a season of college games stays inside its budget", () => {
		assert.isBelow(timings.get("season: games in memory")!, BUDGET_MS.season);
	});

	test("an offseason stays inside its budget", () => {
		assert.isBelow(total("offseason: "), BUDGET_MS.offseason);
	});

	test("a week the worker played is revealed inside its budget", () => {
		assert.isBelow(timings.get(LABEL.heldWeek)!, BUDGET_MS.heldWeek);
	});

	test("the pro phase change waits for the close and the leavers only, inside its budget", () => {
		const waited = [LABEL.close, LABEL.context, LABEL.depart]
			.map((label) => timings.get(label)!)
			.reduce((sum, ms) => sum + ms, 0);
		assert.isBelow(waited, BUDGET_MS.phaseChange);
	});
});
