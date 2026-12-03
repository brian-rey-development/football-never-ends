import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { resetG } from "../../../test/helpers.ts";
import { withTraits } from "../../../test/gmFixtures.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { teamTraitsOf } from "../../../test/fixtures/teamTraits.ts";
import develop from "../player/develop.ts";
import { truePerceive, type Perceived } from "../draft/runPicks.ts";
import { makeCanSign } from "./canSign.ts";
import getBest, { decisionCandidates, pickAmong } from "./getBest.ts";
import generate from "../player/generate.ts";
import updateValues from "../player/updateValues.ts";

// getBest leaves out the free agents that cannot change its answer before it estimates anybody. pickAmong over every free agent is the answer without that shortcut, so the two must always agree.
const POOL_SIZE = 220;
const MAX_ROSTER = 53;
const NUM_SCENARIOS = 400;
const SEED = 11;
const MIN_AGE = 22;
const AGE_SPAN = 12;
const SHARE_AT_MIN_CONTRACT = 0.6;
const SHARE_INJURED = 0.1;
const MAX_EXTRA_AMOUNT = 9000;
const ROSTER_SIZES = [44, 51, 52, MAX_ROSTER];
const CAP_ROOMS = [undefined, 60_000, 4000, 600, 0, 0, -5000, -5000];
// Most rosters keep every key position, because a missing one is filled whatever the cap room is
const MISSING_POSITIONS = [undefined, undefined, undefined, "QB", "K", "P"];
const MIN_SHARE_OF_EACH_OUTCOME = 0.05;
const KEY_POSITIONS = ["QB", "QB", "K", "P"];
const NOISE = 25;

let roster: Player[];
let pool: Player[];

const makePlayers = async (tid: number, count: number, firstPid: number) => {
	const players: Player[] = [];
	for (let i = 0; i < count; i++) {
		const age = MIN_AGE + (i % AGE_SPAN);
		const p = generate(tid, age, g.get("season") - 2, true);
		develop(p, 0);
		await updateValues(p);
		players.push({ ...p, pid: firstPid + i });
	}
	return players;
};

const withMarket = (p: Player, random: () => number): Player => {
	const minContract = g.get("minContract");
	const amount =
		random() < SHARE_AT_MIN_CONTRACT
			? minContract
			: minContract + 1 + Math.floor(random() * MAX_EXTRA_AMOUNT);
	const gamesRemaining = random() < SHARE_INJURED ? 3 : 0;
	return {
		...p,
		contractDemand: { ...p.contractDemand!, amount },
		injury: { ...p.injury, gamesRemaining },
	};
};

// A team's own view of each player, fixed per player so a ranking can be repeated
const makeNoisyPerceive = (seed: number) => {
	const offsets = new Map<number, number>();
	const random = makeSeededRandom(seed);
	let calls = 0;
	const perceive = (p: Player): Perceived => {
		calls += 1;
		const offset = offsets.getOrInsertComputed(
			p.pid,
			() => (random() - 0.5) * NOISE,
		);
		const exact = truePerceive(p);
		return { ...exact, value: exact.value + offset };
	};
	return { perceive, calls: () => calls };
};

const pickOne = <T>(items: readonly T[], random: () => number) =>
	items[Math.floor(random() * items.length)]!;

const makeScenario = (random: () => number) => {
	const size = pickOne(ROSTER_SIZES, random);
	const withoutPosition = pickOne(MISSING_POSITIONS, random);
	const capRoom = pickOne(CAP_ROOMS, random);
	return {
		players: roster
			.filter((p) => p.ratings.at(-1)!.pos !== withoutPosition)
			.slice(0, size),
		payroll: capRoom === undefined ? undefined : g.get("salaryCap") - capRoom,
		team: pickOne(
			[undefined, teamTraitsOf(withTraits({ capDiscipline: random() }))],
			random,
		),
		freeAgents: pool.filter(() => random() < 0.7),
	};
};

// A roster that needs no key position until a scenario takes one away
const withKeyPositions = (players: Player[]) =>
	players.map((p, i): Player => {
		const pos = KEY_POSITIONS[i];
		if (pos === undefined) {
			return p;
		}
		const ratings = p.ratings.with(-1, { ...p.ratings.at(-1)!, pos });
		return { ...p, ratings: ratings as Player["ratings"] };
	});

const originalRandom = Math.random;

beforeAll(async () => {
	resetG();
	local.playerOvrMean = 48;
	local.playerOvrStd = 11;
	local.playerOvrMeanStdStale = false;
	const random = makeSeededRandom(SEED);
	Math.random = random;
	roster = withKeyPositions(await makePlayers(0, MAX_ROSTER + 6, 0));
	const freeAgents = await makePlayers(PLAYER.FREE_AGENT, POOL_SIZE, 1000);
	pool = freeAgents.map((p) => withMarket(p, random));
});

afterAll(() => {
	Math.random = originalRandom;
});

describe("getBest and the free agents it leaves out", () => {
	test("it signs the player it would sign after estimating every free agent", () => {
		const random = makeSeededRandom(SEED + 1);
		let signed = 0;
		let passed = 0;
		for (let i = 0; i < NUM_SCENARIOS; i++) {
			const { players, payroll, team, freeAgents } = makeScenario(random);
			const { perceive } = makeNoisyPerceive(i);
			const canSign = makeCanSign(players, payroll, team);
			const full = pickAmong(players, freeAgents, canSign, perceive, team);
			const best = getBest(players, freeAgents, payroll, perceive, team);
			assert.strictEqual(best, full, `scenario ${i}`);
			signed += best ? 1 : 0;
			passed += best ? 0 : 1;
		}
		assert.isAbove(signed, NUM_SCENARIOS * MIN_SHARE_OF_EACH_OUTCOME);
		assert.isAbove(
			passed,
			NUM_SCENARIOS * MIN_SHARE_OF_EACH_OUTCOME,
			`${passed}`,
		);
	});

	test("a full roster with no cap room estimates nobody", () => {
		const { perceive, calls } = makeNoisyPerceive(1);
		const players = roster.slice(0, MAX_ROSTER);
		const best = getBest(players, pool, g.get("salaryCap"), perceive);
		assert.isUndefined(best);
		assert.strictEqual(calls(), 0);
	});

	test("a full roster with a little cap room only looks at the positions it could sign", () => {
		const players = roster.slice(0, MAX_ROSTER);
		const payroll = g.get("salaryCap") - g.get("minContract") * 1.2;
		const canSign = makeCanSign(players, payroll, undefined);
		const candidates = decisionCandidates(pool, canSign);
		const positions = new Set(
			pool.filter(canSign).map((p) => p.ratings.at(-1)!.pos),
		);
		assert.isAbove(candidates.length, 0);
		assert.isBelow(candidates.length, pool.length / 2);
		for (const p of candidates) {
			assert.isTrue(positions.has(p.ratings.at(-1)!.pos));
		}
	});

	test("the candidates keep the order they were given in", () => {
		const canSign = makeCanSign(roster.slice(0, 44), undefined, undefined);
		assert.deepStrictEqual(decisionCandidates(pool, canSign), pool);
	});
});
