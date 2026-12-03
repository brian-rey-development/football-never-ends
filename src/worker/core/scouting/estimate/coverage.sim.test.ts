import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../../../common/constants.ts";
import { POSITIONS } from "@fne/football";
import { PUBLIC_TID, asRecord } from "@fne/football/scouting";
import { getEnv, saveWorkerState } from "../../../../test/helpers.ts";
import { SAMPLING_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import {
	measureCoverage,
	measureLeagueCoverage,
	percentile,
	type CoverageResult,
} from "../../../../test/scouting/coverageKit.ts";
import {
	ageOf,
	cycleSource,
	flatSource,
	inPosition,
	makePools,
	yearsSinceDraft,
	type Age,
} from "../../../../test/scouting/population.ts";
import {
	estimateFor,
	makeBase,
	makeCase,
	rowOf,
	SEASON,
	setSeed,
	setUpLeague,
	type TestPlayer,
} from "../../../../test/scouting/testKit.ts";
import {
	makeOwnVeteran,
	makeVeteran,
	type Scenario,
} from "../../../../test/scouting/testVeterans.ts";
// Every league has its own department leans, and they are shared by every player the user's team judges, so it is the leagues that count and not the players. With these numbers one standard error of a coverage is about 0.007 at 90% and 0.011 at 50%.
const NUM_LEAGUES = 1000;
const PLAYERS_PER_LEAGUE = 2;

// A coverage is compared with what its own intervals declare, and a difference that is more than this many standard errors of the same run is a drift and not luck (a normal is that far out once in 16000). The seeds are fixed, so a run that passes passes every time. Draws depend on how many random numbers a player's estimate consumes, so a change that reorders them can move a run by luck, and then the seeds are picked again and what is measured is what has to be checked (SCOUTING_TEST_SEED runs the same tests on other leagues).
const SIGMAS = 4;

// Near full coverage the standard error is nearly zero, so a hair of extra coverage on a measurable that an interval can hardly miss is not a drift
const MIN_TOLERANCE = 0.005;

// Prints a measurement when COVERAGE_PRINT is set, to read the coverage numbers off a run
const printMeasurement = (text: string) => {
	if (getEnv("COVERAGE_PRINT") !== undefined) {
		console.log(`[coverage] ${text}`);
	}
};

const LEAGUE_COVERAGE_LEAGUES = 100;
const LEAGUE_COVERAGE_PLAYERS = 300;
const WORST_LEAGUE_SHARE = 0.05;

// What a league that the lean goes against may drop to. The coverage of the 90% interval is a promise over leagues, and a user in the worst one in twenty should still be right more than four times in five. It is the lowest of the five scenarios and four sports, the worst measured being 0.85 for hockey, with a little more than a standard error of the 100 leagues below it.
const WORST_LEAGUE_COVERAGE = 0.83;
const INVARIANT_LEAGUES = 40;

// The user's sd of a rating carries the lean of its departments, which the market has none of, so where the user knows a player hardly better than the market does it can be that much wider than the market's
const LEAN_TOLERANCE = 1.01;

// A skill rating, a measurable that an injury can take from, and where the sport has one, a rating that only an injury can take from
const RATING_KEYS: string[] = ["tha", "spd", "thp"];

// The levels the ratings of a flat player all sit at. The coverage of his ratings is checked at each of them and not on average over them, where a level that fails could be made up for by one that does not. His ovr and pot are not measured (ovrPot in coverageKit.ts), which is done on players as the game makes them.
const LEVELS = [30, 38, 46, 54, 62];

// What the sd of ovr and pot is known to miss by, which is more than four standard errors and is not fixed. The sd comes from first-order error propagation (ovr.ts), and ovr has kinks, the fudge factor of its formula where its slope changes and the two roundings of a kicker's or a punter's. Where a rating is near one, the real error is not the slope times the error of the ratings. Trying a secant over the interval, a slope and curvature at the size of each rating's sd, and a slope at the sd of the combined error each moved some positions closer and others further, so none went in. These are bounds the numbers must stay in and not figures to aim for, and what is measured for each cell is printed with COVERAGE_PRINT.
const GENERATED_ALLOWANCE = {
	ovr: 0.055,
	kicker: 0.06,

	// Hockey's veterans are known to a point or two, where rounding is most of what an interval is, and a potential that is floored at ovr is then skewed so much that the interval misses by more than in the other sports
	pot: 0.04,

	// A kicker's or a punter's potential is floored at his ovr more often than not, so its interval covers more than it says. With rosters of 53 a team keeps one of each, the pools hold about 260 where they held 360, and the low backups whose wide errors hid the skew are gone. Measured at 0.038 to 0.056 over four seeds.
	kickerPot: 0.065,
};

const KICKING_POSITIONS = ["K", "P"];

const allowanceOf = (position: string) => (key: string) => {
	const [name] = key.split(":");
	const kicking = KICKING_POSITIONS.includes(position);
	if (name === "ovr") {
		return kicking ? GENERATED_ALLOWANCE.kicker : GENERATED_ALLOWANCE.ovr;
	}
	if (name === "pot") {
		return kicking ? GENERATED_ALLOWANCE.kickerPot : GENERATED_ALLOWANCE.pot;
	}
	return 0;
};

const PRIMARY_KEY = RATING_KEYS[0]!;

// Leagues the game creates, which give the pools of prospects and of the players of a league. Enough that a position's rarest players are in them.
const POOL_LEAGUES = 6;
const POOL_TIMEOUT_MS = 5 * 60 * 1000;

// The player made up with every rating at one level has the age of a draft prospect or of a veteran, and is not drawn from a league
const FLAT_PROSPECT_AGE = 21;
const FLAT_VETERAN_AGE = 29;
const FLAT_VETERAN_YEARS = 6;

type AgedScenario = Scenario & { age: Age };

const describeCoverage = () => {
	let base: TestPlayer;
	let restoreState: () => void;
	const pools = {} as Record<Age, TestPlayer[]>;

	beforeAll(async () => {
		restoreState = saveWorkerState();
		const made = await makePools(POOL_LEAGUES);
		pools.prospect = made.prospect;
		pools.veteran = made.veteran;
		for (const [age, pool] of Object.entries(pools)) {
			assert.isNotEmpty(pool, `no ${age} in the pool leagues`);
		}
		setUpLeague();
		base = await makeBase();
	}, POOL_TIMEOUT_MS);

	afterAll(() => {
		restoreState();
	});

	const prospect = (reports: number): AgedScenario => ({
		age: "prospect",
		name:
			reports === 0
				? "unscouted prospect"
				: `prospect with ${reports} report${reports === 1 ? "" : "s"}`,
		make: (b, pid) =>
			makeCase(b, {
				pid,
				tid: PLAYER.UNDRAFTED,
				yearsInLeague: 0,
				age: ageOf(b),
				reportSeasons: reports > 0 ? [SEASON] : [],
				reportCount: reports,
			}),
	});

	const veteran = (
		name: string,
		options: Omit<Parameters<typeof makeVeteran>[1], "pid" | "years" | "age">,
	): AgedScenario => ({
		age: "veteran",
		name,
		make: (b, pid) =>
			makeVeteran(b, {
				years: yearsSinceDraft(b),
				age: ageOf(b),
				...options,
				pid,
			}),
	});

	const ownVeteran: AgedScenario = {
		age: "veteran",
		name: "user's own veteran",
		make: (b, pid) => makeOwnVeteran(b, pid, yearsSinceDraft(b), ageOf(b)),
	};

	const stale = veteran("report two seasons stale", {
		reportSeasons: [SEASON - 2],
	});
	const injured = veteran("severe injury this season", {
		reportSeasons: [SEASON - 1],
		injurySeasons: [{ season: SEASON, games: 15 }],
	});

	const withLean = [prospect(1), prospect(3), ownVeteran, stale, injured];

	const scenarios: AgedScenario[] = [
		prospect(0),
		prospect(1),
		prospect(2),
		prospect(3),
		veteran("outside veteran, starter", {}),
		veteran("outside veteran, backup", { share: 0.1 }),
		ownVeteran,
		stale,
		injured,
	];

	// What a coverage may differ from its declared figure by, in both directions, so an interval that is too wide fails as one that is too narrow does
	const findMisses = (
		result: CoverageResult,
		label: string,
		allowance: (key: string) => number = () => 0,
	) => {
		const misses: string[] = [];
		for (const [key, hits] of Object.entries(result.hits)) {
			const declared = result.declared[key]!;
			const standardError = result.standardError[key]!;
			const gap = hits - declared;
			const tolerance = Math.max(
				MIN_TOLERANCE,
				SIGMAS * standardError,
				allowance(key),
			);
			printMeasurement(
				`${label} | ${key} hit=${hits.toFixed(4)} declared=${declared.toFixed(4)} gap=${gap.toFixed(4)} se=${standardError.toFixed(4)}`,
			);
			if (Math.abs(gap) > tolerance) {
				misses.push(
					`${label} ${key}: ${hits.toFixed(4)} against ${declared.toFixed(4)} (${(gap / standardError).toFixed(1)} standard errors)`,
				);
			}
		}
		return misses;
	};

	const options = { leagues: NUM_LEAGUES, perLeague: PLAYERS_PER_LEAGUE };

	// A player with every rating at one level has the age of the scenario's players, and the ratings are what is measured, because an estimate of ovr is brought back toward the players of a position and a made up player is not one of them
	const getFlatBase = (scenario: AgedScenario): TestPlayer =>
		scenario.age === "prospect"
			? {
					...base,
					born: { ...base.born, year: SEASON - FLAT_PROSPECT_AGE },
					draft: { ...base.draft, year: SEASON },
				}
			: {
					...base,
					born: { ...base.born, year: SEASON - FLAT_VETERAN_AGE },
					draft: { ...base.draft, year: SEASON - FLAT_VETERAN_YEARS },
				};

	const checkFlat = (scenario: AgedScenario) => {
		const misses: string[] = [];
		const flatBase = getFlatBase(scenario);
		for (const level of LEVELS) {
			misses.push(
				...findMisses(
					measureCoverage(
						scenario,
						flatSource(flatBase, level, rowOf(base).pos),
						{ ...options, keys: RATING_KEYS, ovrPot: false },
					),
					`${scenario.name} | flat ${level} ratings`,
				),
			);
		}
		assert.deepEqual(misses, []);
	};

	const checkGenerated = (scenario: AgedScenario) => {
		const misses: string[] = [];
		for (const position of POSITIONS as string[]) {
			const players = inPosition(pools[scenario.age], position);
			if (players.length === 0) {
				continue;
			}
			misses.push(
				...findMisses(
					measureCoverage(scenario, cycleSource(players, PLAYERS_PER_LEAGUE), {
						...options,
						keys: [],
					}),
					`${scenario.name} | generated ${position}`,
					allowanceOf(position),
				),
			);
		}
		assert.deepEqual(misses, []);
	};

	describe("interval coverage over leagues", () => {
		for (const scenario of scenarios) {
			test(
				`${scenario.name}, ratings of players at each level`,
				{ timeout: SAMPLING_TIMEOUT_MS },
				() => checkFlat(scenario),
			);
			test(
				`${scenario.name}, players as the game makes them`,
				{ timeout: SAMPLING_TIMEOUT_MS },
				() => checkGenerated(scenario),
			);
		}
	});

	describe("the coverage of one league", () => {
		for (const scenario of withLean) {
			test(
				`the worst one in twenty keeps the 90% interval above ${WORST_LEAGUE_COVERAGE}: ${scenario.name}`,
				{ timeout: SAMPLING_TIMEOUT_MS },
				() => {
					const leagues = measureLeagueCoverage(
						scenario,
						cycleSource(pools[scenario.age], LEAGUE_COVERAGE_PLAYERS),
						{
							leagues: LEAGUE_COVERAGE_LEAGUES,
							perLeague: LEAGUE_COVERAGE_PLAYERS,
							keys: [PRIMARY_KEY],
						},
					);
					for (const [name, coverage] of Object.entries(leagues)) {
						printMeasurement(
							`${scenario.name} ${name} p5=${percentile(coverage, WORST_LEAGUE_SHARE).toFixed(4)}`,
						);
						assert.isAtLeast(
							percentile(coverage, WORST_LEAGUE_SHARE),
							WORST_LEAGUE_COVERAGE,
							name,
						);
					}
				},
			);
		}
	});

	describe("what the user's team shows", () => {
		test("is never less sure than it says, and never less sure than the market, for any rating", () => {
			for (const scenario of scenarios) {
				for (let league = 1; league <= INVARIANT_LEAGUES; league++) {
					setSeed(league);
					const p = scenario.make(base, league);
					const user = estimateFor(p, 0, { full: true });
					const market = estimateFor(p, PUBLIC_TID, { full: true });
					for (const key of Object.keys(asRecord(rowOf(p)))) {
						if (typeof user.sds[key] === "number") {
							assert.isAtMost(
								user.sds[key]!,
								market.sds[key]! * LEAN_TOLERANCE,
								`${scenario.name} ${key}`,
							);
						}
					}
				}
			}
		});
	});
};

describeCoverage();
