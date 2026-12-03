import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import { POSITION_COUNTS, positionCount } from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import { resetCache, resetG, saveWorkerState } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import playerGenerate from "../player/generate.ts";
import capCasualties from "./capCasualties.ts";
import teamGenerate from "./generate.ts";

const USER_TID = 0;
const AI_TID = 1;
const NUM_TEAMS = 2;
const DRAFT_YEAR = 2015;
const FIRST_SEASON = 2017;
const CONTRACT_YEARS = 3;
const EXPIRED_GUARANTEE = 2016;
const LIVE_GUARANTEE = 2019;
const BASE_VALUE = 60;
const BASE_SALARY = 2000;
const OVERPAID_VALUE = 40;
const OVERPAID_SALARY = 30000;
const ANCHOR_SALARY = 100000;
const PRIME_AGE = 27;
const VETERAN_AGE = 31;
const OLDEST_AGE = 34;
const POSITION_FLOOR_SHARE = 0.5;
const KEY_QB_FLOOR = 2;
const MAX_CUTS = 6;
const OVERPAID_POSITIONS = ["WR", "OL", "DL", "LB", "CB", "S", "RB"];

let restoreWorkerState = () => {};

beforeAll(() => {
	restoreWorkerState = saveWorkerState();
});

afterAll(() => restoreWorkerState());

type Spec = {
	pos: string;
	age?: number;
	value?: number;
	salary?: number;
	guaranteedThrough?: number;
};

let nextPid = 1;

const makePlayer = (tid: number, spec: Spec): Player => {
	const p = playerGenerate(tid, spec.age ?? PRIME_AGE, DRAFT_YEAR, true);
	last(p.ratings).pos = spec.pos;
	p.value = spec.value ?? BASE_VALUE;
	p.valueNoPot = p.value;
	p.injury = { type: "Healthy", gamesRemaining: 0 };
	delete p.contractDemand;
	const salary = spec.salary ?? BASE_SALARY;
	p.contracts = [
		{
			type: "unknown",
			start: FIRST_SEASON,
			amounts: Array.from({ length: CONTRACT_YEARS }, () => salary),
			payments: [],
			...(spec.guaranteedThrough === undefined
				? {}
				: { guaranteedThrough: spec.guaranteedThrough }),
		},
	];
	return { ...p, pid: nextPid++ };
};

const floorOf = (pos: string) =>
	Math.max(
		pos === "QB" ? KEY_QB_FLOOR : 1,
		Math.ceil(positionCount(pos)! * POSITION_FLOOR_SHARE),
	);

// Every position at its floor and paid below market, so none of them is a candidate
const baseRoster = (): Spec[] =>
	Object.keys(POSITION_COUNTS).flatMap((pos) =>
		Array.from({ length: floorOf(pos) }, () => ({ pos })),
	);

const overpaid = (pos: string, extra: Partial<Spec> = {}): Spec => ({
	pos,
	age: VETERAN_AGE,
	value: OVERPAID_VALUE,
	salary: OVERPAID_SALARY,
	guaranteedThrough: EXPIRED_GUARANTEE,
	...extra,
});

// Fully guaranteed, so it adds payroll without being a candidate
const anchor = (): Spec => ({
	pos: "P",
	salary: ANCHOR_SALARY,
	guaranteedThrough: LIVE_GUARANTEE,
});

const setup = async (rosters: Record<number, Spec[]>) => {
	resetG();
	nextPid = 1;
	g.setWithoutSavingToDB("numTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("numActiveTeams", NUM_TEAMS);
	g.setWithoutSavingToDB("godMode", true);
	const players = Object.entries(rosters).flatMap(([tid, specs]) =>
		specs.map((spec) => makePlayer(Number(tid), spec)),
	);
	await resetCache({
		players,
		teams: helpers.getTeamsDefault().slice(0, NUM_TEAMS).map(teamGenerate),
	});
	return players;
};

const freeAgentPids = async () =>
	(await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT))
		.map((p) => p.pid)
		.sort((a, b) => a - b);

describe("capCasualties", () => {
	test("a team over the target cuts its most overpaid veteran with no guarantee left", async () => {
		const players = await setup({
			[AI_TID]: [
				...baseRoster(),
				overpaid("WR", { age: OLDEST_AGE }),
				...OVERPAID_POSITIONS.map((pos) => overpaid(pos)),
			],
		});
		const oldest = players.find(
			(p) => p.born.year === g.get("season") - OLDEST_AGE,
		)!;
		const released = await capCasualties();
		assert.deepStrictEqual(released, [oldest.pid]);
		assert.deepStrictEqual(await freeAgentPids(), [oldest.pid]);
	});

	test("a team with enough cap room cuts nobody", async () => {
		await setup({ [AI_TID]: [...baseRoster(), overpaid("WR")] });
		assert.deepStrictEqual(await capCasualties(), []);
	});

	test("salary that is still guaranteed is never cut", async () => {
		const unguaranteed = [LIVE_GUARANTEE, undefined].flatMap(
			(guaranteedThrough) =>
				OVERPAID_POSITIONS.map((pos) => overpaid(pos, { guaranteedThrough })),
		);
		await setup({ [AI_TID]: [...baseRoster(), anchor(), ...unguaranteed] });
		assert.deepStrictEqual(await capCasualties(), []);
	});

	test("a position at its floor keeps its players", async () => {
		const withoutQBs = baseRoster().filter((spec) => spec.pos !== "QB");
		const heavy = [anchor(), anchor(), anchor()];
		await setup({
			[AI_TID]: [...withoutQBs, ...heavy, overpaid("QB"), overpaid("QB")],
		});
		assert.deepStrictEqual(await capCasualties(), []);

		await setup({
			[AI_TID]: [
				...withoutQBs,
				...heavy,
				overpaid("QB"),
				overpaid("QB"),
				{ pos: "QB" },
			],
		});
		assert.strictEqual((await capCasualties()).length, 1);
	});

	test("a team never cuts more than the per-team limit", async () => {
		await setup({
			[AI_TID]: [
				...baseRoster(),
				anchor(),
				anchor(),
				...Array.from({ length: MAX_CUTS * 2 }, () => overpaid("OL")),
			],
		});
		const released = await capCasualties();
		assert.strictEqual(released.length, MAX_CUTS);
	});

	test("a user team is untouched", async () => {
		await setup({
			[USER_TID]: [
				...baseRoster(),
				anchor(),
				...Array.from({ length: MAX_CUTS }, () => overpaid("OL")),
			],
		});
		assert.deepStrictEqual(await capCasualties(), []);
		assert.deepStrictEqual(await freeAgentPids(), []);
	});
});
