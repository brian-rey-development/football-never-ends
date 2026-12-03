import { makeSeededRandom } from "@fne/kernel";
import { assert, afterEach, beforeAll, describe, test, vi } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import { shuffle } from "../../../common/random.ts";
import type { ExecutiveTraits } from "../../../common/executiveTypes.ts";
import type { Player } from "../../../common/types/player.ts";
import { resetG, withSeededRandom } from "../../../test/helpers.ts";
import { withTraits } from "../../../test/gmFixtures.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { POSITION_GROUP } from "../executive/index.ts";
import type { TeamTraits } from "../executive/index.ts";
import { teamTraitsOf } from "../../../test/fixtures/teamTraits.ts";
import develop from "../player/develop.ts";
import { truePerceive } from "../draft/runPicks.ts";
import getBest from "./getBest.ts";
import { leanRank } from "./traitRank.ts";
import generate from "../player/generate.ts";
import updateValues from "../player/updateValues.ts";
import { NEUTRAL_TRAITS } from "../executive/testing/internals.ts";

const POOL_SIZE = 260;
const ROSTER_SIZE = 45;
const SAMPLE_SIZE = 40;
const NUM_SAMPLES = 200;
const NUM_PICKS = 8;
const SEED = 7;
const BIG_AMOUNT = 9000;
const MID_AMOUNT = 3000;
const CAP_ROOM = 10000;
const MAX_AGE_SPAN = 14;
const MIN_AGE = 22;
const YOUNG_AGE = 27;
const OLD_AGE = 31;

let roster: Player[];
let pool: Player[];

const NEUTRAL_TEAM = teamTraitsOf(NEUTRAL_TRAITS);

const makePlayers = async (tid: number, count: number, firstPid: number) => {
	const players: Player[] = [];
	for (let i = 0; i < count; i++) {
		const age = MIN_AGE + (i % MAX_AGE_SPAN);
		const p = generate(tid, age, g.get("season") - 2, true);
		develop(p, 0);
		await updateValues(p);
		players.push({ ...p, pid: firstPid + i });
	}
	return players;
};

const positionOf = (p: Player) => p.ratings.at(-1)!.pos;

const sample = (seed: number) => {
	const copy = [...pool];
	shuffle(copy, seed * POOL_SIZE);
	return copy.slice(0, SAMPLE_SIZE);
};

const pickOrder = (
	candidates: Player[],
	payroll: number | undefined,
	team: TeamTraits | undefined,
) => {
	let left = candidates;
	const order: Player[] = [];
	for (let i = 0; i < NUM_PICKS; i++) {
		const best = getBest(roster, left, payroll, truePerceive, team);
		if (!best) {
			break;
		}
		order.push(best);
		left = left.filter((p) => p !== best);
	}
	return order;
};

const withAmount = (p: Player, amount: number, pid: number): Player => ({
	...p,
	pid,
	contractDemand: { ...p.contractDemand!, amount },
});

beforeAll(async () => {
	resetG();
	local.playerOvrMean = 48;
	local.playerOvrStd = 11;
	local.playerOvrMeanStdStale = false;
	const all = await withSeededRandom(SEED, () =>
		makePlayers(PLAYER.FREE_AGENT, POOL_SIZE + ROSTER_SIZE, 0),
	);
	roster = all.slice(0, ROSTER_SIZE);
	pool = all.slice(ROSTER_SIZE);
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("neutrality", () => {
	test("no team and a neutral team pick the same players in the same order", () => {
		const payroll = g.get("salaryCap") - 20000;
		for (let i = 0; i < NUM_SAMPLES; i++) {
			const candidates = sample(i);
			const off = pickOrder(candidates, payroll, undefined);
			const neutral = pickOrder(candidates, payroll, NEUTRAL_TEAM);
			assert.strictEqual(off.length, neutral.length);
			off.forEach((p, index) => assert.isTrue(Object.is(p, neutral[index])));
		}
	});

	test("a neutral team makes no extra Math.random call", () => {
		const spy = vi.spyOn(Math, "random");
		pickOrder(pool.slice(0, SAMPLE_SIZE), 0, undefined);
		const offCalls = spy.mock.calls.length;
		spy.mockClear();
		pickOrder(pool.slice(0, SAMPLE_SIZE), 0, NEUTRAL_TEAM);
		assert.strictEqual(spy.mock.calls.length, offCalls);
	});

	test("the rank key of a neutral team is the plain ovr difference", () => {
		const random = makeSeededRandom(SEED);
		for (let i = 0; i < NUM_SAMPLES; i++) {
			const diff = random() * 4 - 2;
			const age = MIN_AGE + Math.floor(random() * MAX_AGE_SPAN);
			const amount = 500 + random() * 30000;
			const candidate = { group: "OL" as const, age };
			const key = leanRank(diff, candidate, amount, 200000, NEUTRAL_TEAM);
			assert.isTrue(Object.is(key, diff));
			assert.isTrue(
				Object.is(leanRank(diff, candidate, amount, 200000, undefined), diff),
			);
		}
	});
});

describe("the cap ceiling", () => {
	const randomTraits = (random: () => number): ExecutiveTraits => ({
		...NEUTRAL_TRAITS,
		winNow: random(),
		riskTolerance: random(),
		capDiscipline: random(),
	});

	test("never loosens", () => {
		const random = makeSeededRandom(SEED);
		const salaryCap = g.get("salaryCap");
		const minContract = g.get("minContract");
		const expensive = pool.filter(
			(p) => p.contractDemand!.amount > minContract,
		);
		for (let i = 0; i < NUM_SAMPLES; i++) {
			const payroll = salaryCap - random() * 12000;
			const team = teamTraitsOf(randomTraits(random));
			const best = getBest(roster, expensive, payroll, truePerceive, team);
			const neutral = getBest(roster, expensive, payroll, truePerceive);
			if (best) {
				assert.isAtMost(best.contractDemand!.amount + payroll, salaryCap);
				assert.isDefined(neutral);
			}
		}
	});

	test("a disciplined GM holds a reserve a neutral GM spends", () => {
		const candidate = [withAmount(pool[0]!, BIG_AMOUNT, 9001)];
		const capRoomPayroll = g.get("salaryCap") - CAP_ROOM;
		const args = [roster, candidate, capRoomPayroll, truePerceive] as const;
		const disciplined = teamTraitsOf(withTraits({ capDiscipline: 1 }));
		assert.strictEqual(getBest(...args, NEUTRAL_TEAM), candidate[0]);
		assert.strictEqual(getBest(...args, undefined), candidate[0]);
		assert.isUndefined(getBest(...args, disciplined));
	});

	test("an undisciplined GM spends exactly what a neutral GM does", () => {
		const candidate = [withAmount(pool[0]!, BIG_AMOUNT, 9001)];
		const careless = teamTraitsOf(withTraits({ capDiscipline: 0 }));
		assert.strictEqual(
			getBest(
				roster,
				candidate,
				g.get("salaryCap") - BIG_AMOUNT,
				truePerceive,
				careless,
			),
			candidate[0],
		);
		assert.isUndefined(
			getBest(
				roster,
				candidate,
				g.get("salaryCap") - BIG_AMOUNT + 1,
				truePerceive,
				careless,
			),
		);
	});

	test("minimum contract fill ignores the reserve", () => {
		const minimum = [withAmount(pool[0]!, g.get("minContract"), 9002)];
		const disciplined = teamTraitsOf(withTraits({ capDiscipline: 1 }));
		const overCeiling = g.get("salaryCap") - 100;
		assert.strictEqual(
			getBest(roster, minimum, overCeiling, truePerceive, disciplined),
			minimum[0],
		);
	});
});

describe("the ranking", () => {
	// The roster has no QB, so he adds a large positive difference, and his ask is above the minimum so the position filter keeps both clones
	const aQuarterback = () =>
		withAmount(
			pool.find((p) => positionOf(p) === "QB")!,
			MID_AMOUNT,
			9100,
		);

	const clone = (p: Player, pid: number, overrides: Partial<Player>) => ({
		...p,
		pid,
		...overrides,
	});

	test("a win-now GM signs the older of two equal players, a rebuilder the younger", () => {
		const qb = aQuarterback();
		const season = g.get("season");
		const young = clone(qb, 9101, {
			born: { ...qb.born, year: season - YOUNG_AGE },
		});
		const old = clone(qb, 9102, {
			born: { ...qb.born, year: season - OLD_AGE },
		});
		const rosterNoQb = roster.filter((p) => positionOf(p) !== "QB");
		const pick = (winNow: number) =>
			getBest(
				rosterNoQb,
				[young, old],
				undefined,
				truePerceive,
				teamTraitsOf(withTraits({ winNow })),
			);
		assert.strictEqual(pick(1), old);
		assert.strictEqual(pick(0), young);
		assert.strictEqual(pick(0.5), young);
	});

	test("a disciplined GM signs the cheaper of two equal players", () => {
		const qb = aQuarterback();
		const cheap = withAmount(qb, 2000, 9103);
		const dear = withAmount(qb, 20000, 9104);
		const rosterNoQb = roster.filter((p) => positionOf(p) !== "QB");
		const pick = (capDiscipline: number) =>
			getBest(
				rosterNoQb,
				[dear, cheap],
				undefined,
				truePerceive,
				teamTraitsOf(withTraits({ capDiscipline })),
			);
		assert.strictEqual(pick(1), cheap);
		assert.strictEqual(pick(0), dear);
	});

	test("an OL lean ranks an OL above an equal WR", () => {
		const diff = 1;
		const amount = 5000;
		const lean = teamTraitsOf(
			withTraits({ positional: { ...NEUTRAL_TRAITS.positional, OL: 1 } }),
		);
		const ol = leanRank(
			diff,
			{ group: "OL", age: YOUNG_AGE },
			amount,
			200000,
			lean,
		);
		const wr = leanRank(
			diff,
			{ group: POSITION_GROUP.WR!, age: YOUNG_AGE },
			amount,
			200000,
			lean,
		);
		assert.isAbove(ol, wr);
		assert.strictEqual(wr, diff);
	});

	test("a lean moves picks toward the favored position over many pools", () => {
		const lean = teamTraitsOf(
			withTraits({ positional: { ...NEUTRAL_TRAITS.positional, OL: 1 } }),
		);
		let neutralOl = 0;
		let leanOl = 0;
		for (let i = 0; i < NUM_SAMPLES; i++) {
			const candidates = sample(i);
			const neutral = getBest(
				roster,
				candidates,
				undefined,
				truePerceive,
				NEUTRAL_TEAM,
			);
			const leaning = getBest(
				roster,
				candidates,
				undefined,
				truePerceive,
				lean,
			);
			neutralOl += neutral && positionOf(neutral) === "OL" ? 1 : 0;
			leanOl += leaning && positionOf(leaning) === "OL" ? 1 : 0;
		}
		assert.isAbove(leanOl, neutralOl);
	});

	test("a negative difference is never multiplied", () => {
		const lean = teamTraitsOf(
			withTraits({
				winNow: 1,
				positional: { ...NEUTRAL_TRAITS.positional, OL: 1 },
			}),
		);
		const key = leanRank(
			-0.5,
			{ group: "OL", age: OLD_AGE },
			5000,
			200000,
			lean,
		);
		assert.isTrue(Object.is(key, -0.5));
	});
});
