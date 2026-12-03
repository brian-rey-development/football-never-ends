import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../../../common/constants.ts";
import { getEnv, saveWorkerState } from "../../../../test/helpers.ts";
import { SAMPLING_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import {
	ageOf,
	makePools,
	yearsSinceDraft,
	type Age,
} from "../../../../test/scouting/population.ts";
import {
	estimateFor,
	makeCase,
	rowOf,
	SEASON,
	setSeed,
	setUpLeague,
	USER_TID,
	type TestPlayer,
} from "../../../../test/scouting/testKit.ts";
import { makeOwnVeteran } from "../../../../test/scouting/testVeterans.ts";

const POOL_LEAGUES = 6;
const POOL_TIMEOUT_MS = 5 * 60 * 1000;
const LEAGUES = 12;
const DECILES = 10;

// What a user who looks at the top tenth of his estimates may expect. The unconditional coverage is 90% on average over every estimate, and an estimate is brought back toward the players of its position by how much of it is error, so the players with the highest estimates are not the ones whose errors pushed them there, and the promise is checked within each tenth of the estimates of a position too.
const MIN_COVERAGE_BY_DECILE = 0.85;

type Draw = { position: string; est: number; hit: boolean };

type Scenario = {
	name: string;
	age: Age;
	keys: ("ovr" | "pot")[];
	make: (p: TestPlayer, pid: number) => TestPlayer;
};

const prospect = (reports: number): Scenario => ({
	name:
		reports === 0 ? "unscouted prospect" : `prospect with ${reports} reports`,
	age: "prospect",
	keys: reports === 0 ? ["ovr"] : ["ovr", "pot"],
	make: (p, pid) =>
		makeCase(p, {
			pid,
			tid: PLAYER.UNDRAFTED,
			yearsInLeague: 0,
			age: 21,
			reportSeasons: reports > 0 ? [SEASON] : [],
			reportCount: reports,
		}),
});

const scenarios: Scenario[] = [
	prospect(0),
	prospect(1),
	prospect(3),
	{
		name: "user's own veteran",
		age: "veteran",
		keys: ["ovr", "pot"],
		make: (p, pid) => makeOwnVeteran(p, pid, yearsSinceDraft(p), ageOf(p)),
	},
];

const draws = (
	scenario: Scenario,
	pool: readonly TestPlayer[],
	key: "ovr" | "pot",
) => {
	const result: Draw[] = [];
	for (let league = 0; league < LEAGUES; league++) {
		setSeed(league + 1);
		pool.forEach((source, i) => {
			const p = scenario.make(source, i + 1);
			const est = estimateFor(p, USER_TID, { full: true });
			const range = key === "ovr" ? est.ovrRange : est.potRange;
			if (!range) {
				return;
			}
			const truth = rowOf(p)[key];
			result.push({
				position: rowOf(p).pos,
				est: est[key],
				hit: truth >= range[0] && truth <= range[1],
			});
		});
	}
	return result;
};

// Within each position, a draw's decile among the estimates of that position, so that a position whose ratings are low overall is not all in the bottom tenth
const coverageByDecile = (all: readonly Draw[]) => {
	const hits = new Array<number>(DECILES).fill(0);
	const counts = new Array<number>(DECILES).fill(0);
	const positions = new Set(all.map((d) => d.position));
	for (const position of positions) {
		const own = all
			.filter((d) => d.position === position)
			.toSorted((a, b) => a.est - b.est);
		own.forEach((d, rank) => {
			const decile = Math.floor((rank * DECILES) / own.length);
			hits[decile]! += d.hit ? 1 : 0;
			counts[decile]! += 1;
		});
	}
	return hits.map((h, i) => h / counts[i]!);
};

const describeConditionalCoverage = () => {
	let restoreState: () => void;
	const pools = {} as Record<Age, TestPlayer[]>;

	beforeAll(async () => {
		restoreState = saveWorkerState();
		const made = await makePools(POOL_LEAGUES);
		pools.prospect = made.prospect;
		pools.veteran = made.veteran;
		setUpLeague();
	}, POOL_TIMEOUT_MS);

	afterAll(() => {
		restoreState();
	});

	describe("coverage within each tenth of the estimates of a position", () => {
		for (const scenario of scenarios) {
			for (const key of scenario.keys) {
				test(
					`${scenario.name}, ${key}`,
					{ timeout: SAMPLING_TIMEOUT_MS },
					() => {
						const table = coverageByDecile(
							draws(scenario, pools[scenario.age], key),
						);
						if (getEnv("COVERAGE_PRINT") !== undefined) {
							console.log(
								`[decile] football ${scenario.name} ${key}: ${table.map((c) => c.toFixed(3)).join(" ")}`,
							);
						}
						for (const [decile, coverage] of table.entries()) {
							assert.isAtLeast(
								coverage,
								MIN_COVERAGE_BY_DECILE,
								`decile ${decile + 1}`,
							);
						}
					},
				);
			}
		}
	});
};

describeConditionalCoverage();
