import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PHASE } from "../common/constants.ts";
import { POSITIONS } from "@fne/football";
import type { CollegeRoster, CollegeTeam } from "@fne/college";
import type { Player } from "../common/types/player.ts";
import { envFlag, envInteger } from "./engine/calibrationNode.ts";
import {
	onSeasonOver,
	settled,
} from "../worker/core/college/runtime/calendar.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	pendingSize,
	readAllRecords,
	readRecord,
} from "../worker/core/college/io/db.ts";
import {
	STARTERS,
	isPlanPosition,
	PLAN_POSITIONS,
	POSITION_PLAN,
	ROSTER_SIZE,
	SEASON_WEEKS,
} from "@fne/college";
import { runOffseason } from "../worker/core/college/runtime/offseason.ts";
import {
	buildWorld,
	PLAYED_WARMUP_SEASONS,
} from "../worker/core/college/runtime/world.ts";
import { idb } from "../worker/db/idb.ts";
import g from "../worker/util/g.ts";
import local from "../worker/util/local.ts";
import { loadNames } from "../worker/util/loadNames.ts";
import { closeFakeLeague, openFakeLeague } from "./fakeLeague.ts";
import { resetCache } from "./helpers.ts";
import { mean } from "./harness/stats.ts";

const LID = 7814;
const START = 2026;
const YEARS = 30;
const DEFAULT_SEED = 20261204;
const PROGRAMS = 130;
const WINDOW = 5;
const TIMEOUT = 900_000;

// Pinned after recruits were lowered by fifteen points. Over seeds 1, 2, 3 and the default, the last five years against the first five moved by at most 0.010 years of age, 0.40 of starter overall and 0.20 of overall for all players, in both directions, so each tolerance is at least twice the largest move.
const AGE_TOLERANCE = 0.05;
const STARTER_OVR_TOLERANCE = 0.8;
const ALL_OVR_TOLERANCE = 0.5;
// Measured between 0.85 and 0.94 in every year of those runs
const MIN_PRESTIGE_CORRELATION = 0.75;
const POOL_SIZE = 224;
const UPPERCLASS_SEASONS = 2;
// Today's generated draft class averages 40.9 over its best 224
const MIN_POOL_OVR = 36;
const MAX_POOL_OVR = 46;
// About half of the players stay five seasons since freshmen who do not start redshirt, which makes a class a little under a quarter of the 7,150 players
const MIN_CLASS = 1300;
const MAX_CLASS = 2000;
const PLAYED_LID = 7815;
const PLAYED_YEARS = 10;
const KEPT_WEEK_SEASONS = 4;
const MEGABYTE = 1_000_000;
// Prestige closes a tenth of the gap to a season's place, so fourteen seasons at the top from the middle would move it 39. The most that seed 20261204 moves a program is 26.1.
const MAX_PRESTIGE_MOVE = 40;
// About a quarter of real scholarship players enter the portal in a year, and part of them leaves for divisions this world does not have
const MIN_TRANSFER_SHARE = 0.04;
const MAX_TRANSFER_SHARE = 0.16;
const PERCENT = 100;

type Year = {
	season: number;
	age: number;
	starterOvr: number;
	allOvr: number;
	prestigeCorrelation: number;
	classSize: number;
	poolOvr: number;
	transferShare: number;
	shortRosters: string[];
};

const ranks = (values: number[]) => {
	const order = values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!);
	const result = Array.from<number>({ length: values.length });
	order.forEach((index, rank) => {
		result[index] = rank;
	});
	return result;
};

const correlation = (a: number[], b: number[]) => {
	const [ma, mb] = [mean(a), mean(b)];
	const cov = a.reduce((sum, value, i) => sum + (value - ma) * (b[i]! - mb), 0);
	const spread = (values: number[], m: number) =>
		Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0));
	return cov / (spread(a, ma) * spread(b, mb));
};

const allPlayers = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const ovrOf = (p: Player) => {
	const row = p.ratings.at(-1)!;
	return row.ovrs?.[row.pos] ?? row.ovr;
};

const starterPids = (roster: CollegeRoster) => {
	const pids = new Map<number, number[]>();
	roster.pid.forEach((pid, i) => {
		const pos = POSITIONS[roster.pos[i]!]!;
		if (isPlanPosition(pos) && roster.depth[i]! < STARTERS[pos]) {
			const ctid = roster.ctid[i]!;
			pids.set(ctid, [...(pids.get(ctid) ?? []), pid]);
		}
	});
	return pids;
};

const shortRosters = (players: Player[]) => {
	const counts = new Map<string, number>();
	for (const p of players) {
		const key = `${p.collegeCareer!.ctid} ${p.ratings.at(-1)!.pos}`;
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	const wrong: string[] = [];
	for (let ctid = 0; ctid < PROGRAMS; ctid++) {
		for (const pos of PLAN_POSITIONS) {
			const count = counts.get(`${ctid} ${pos}`) ?? 0;
			if (count !== POSITION_PLAN[pos]) {
				wrong.push(`${ctid} ${pos} ${count}`);
			}
		}
	}
	return wrong;
};

// The best upperclassmen stand in for a draft class until the Draft plan builds the real pool
const poolOvr = (players: Player[]) => {
	const upper = players.filter(
		(p) => p.collegeCareer!.seasonsPlayed >= UPPERCLASS_SEASONS,
	);
	const best = upper.map(ovrOf).sort((a, b) => b - a);
	return mean(best.slice(0, POOL_SIZE));
};

const arrivedIn = (season: number) => (p: Player) =>
	p.collegeCareer!.transfers.some((move) => move.season === season);

const measure = async (season: number, teams: CollegeTeam[]): Promise<Year> => {
	const players = await allPlayers();
	const byPid = new Map(players.map((p) => [p.pid, p]));
	const starters = starterPids((await readRecord("collegeRosters", season))!);
	const starterOvrs = teams.map((team) =>
		mean(starters.get(team.ctid)!.map((pid) => ovrOf(byPid.get(pid)!))),
	);
	return {
		season,
		age: mean(players.map((p) => season - p.born.year)),
		starterOvr: mean(starterOvrs),
		allOvr: mean(players.map(ovrOf)),
		prestigeCorrelation: correlation(
			ranks(teams.map((team) => team.prestige)),
			ranks(starterOvrs),
		),
		classSize: players.filter((p) => p.collegeCareer!.intakeSeason === season)
			.length,
		poolOvr: poolOvr(players),
		transferShare: players.filter(arrivedIn(season)).length / players.length,
		shortRosters:
			players.length === PROGRAMS * ROSTER_SIZE
				? shortRosters(players)
				: ["size"],
	};
};

describe.skipIf(!envFlag("COLLEGE_SIM"))(
	"thirty years of the college world",
	() => {
		const years: Year[] = [];
		let peakPending = 0;
		let seconds = 0;

		const first = (pick: (year: Year) => number) =>
			mean(years.slice(0, WINDOW).map(pick));
		const final = (pick: (year: Year) => number) =>
			mean(years.slice(-WINDOW).map(pick));

		beforeAll(async () => {
			await openFakeLeague(LID);
			local.playerBioInfo = await loadNames();
			g.setWithoutSavingToDB(
				"scoutingSeed",
				envInteger("COLLEGE_SIM_SEED") ?? DEFAULT_SEED,
			);
			const started = performance.now();
			await buildWorld(START);
			const teams = await readAllRecords("collegeTeams");
			teams.sort((a, b) => a.ctid - b.ctid);
			for (let year = 1; year <= YEARS; year++) {
				await runOffseason(START + year - 1);
				peakPending = Math.max(peakPending, pendingSize());
				years.push(await measure(START + year, teams));
			}
			seconds = (performance.now() - started) / 1000;
			console.log(
				`college world: ${YEARS} years of ${PROGRAMS} programs in ${seconds.toFixed(1)} s, peak pending size ${peakPending}`,
			);
			const moved = (pick: (year: Year) => number) =>
				(final(pick) - first(pick)).toFixed(3);
			const sizes = years.map((y) => y.classSize);
			const weakest = Math.min(...years.map((y) => y.prestigeCorrelation));
			console.log(
				`last ${WINDOW} years against the first ${WINDOW}: age ${moved((y) => y.age)}, starters ${moved((y) => y.starterOvr)}, all ${moved((y) => y.allOvr)}, classes ${Math.min(...sizes)} to ${Math.max(...sizes)}, prestige ${weakest.toFixed(2)} or more`,
			);
			console.table(
				years.map((y) => ({
					season: y.season,
					age: y.age.toFixed(3),
					starters: y.starterOvr.toFixed(2),
					all: y.allOvr.toFixed(2),
					prestige: y.prestigeCorrelation.toFixed(2),
					class: y.classSize,
					pool: y.poolOvr.toFixed(1),
					moved: `${(y.transferShare * PERCENT).toFixed(1)}%`,
				})),
			);
		}, TIMEOUT);

		afterAll(() => {
			discardPending();
			closeFakeLeague();
		});

		test("every program has 55 players on the position plan in every year", () => {
			for (const year of years) {
				assert.deepStrictEqual(year.shortRosters, [], `season ${year.season}`);
			}
		});

		test("age does not drift", () => {
			assert.closeTo(
				final((y) => y.age),
				first((y) => y.age),
				AGE_TOLERANCE,
			);
		});

		test("the overall of starters does not drift", () => {
			assert.closeTo(
				final((y) => y.starterOvr),
				first((y) => y.starterOvr),
				STARTER_OVR_TOLERANCE,
			);
		});

		test("the overall of all players does not drift", () => {
			assert.closeTo(
				final((y) => y.allOvr),
				first((y) => y.allOvr),
				ALL_OVR_TOLERANCE,
			);
		});

		test("better programs keep better starters", () => {
			for (const year of years) {
				assert.isAbove(
					year.prestigeCorrelation,
					MIN_PRESTIGE_CORRELATION,
					`season ${year.season}`,
				);
			}
		});

		test("every class has between 1,300 and 2,000 recruits", () => {
			for (const year of years) {
				assert.isAtLeast(year.classSize, MIN_CLASS, `season ${year.season}`);
				assert.isAtMost(year.classSize, MAX_CLASS, `season ${year.season}`);
			}
		});

		test("a small share of the players changes program every year", () => {
			for (const year of years.slice(-WINDOW)) {
				assert.isAtLeast(year.transferShare, MIN_TRANSFER_SHARE);
				assert.isAtMost(year.transferShare, MAX_TRANSFER_SHARE);
			}
		});

		test("the best upperclassmen are near the level of a draft class of today", () => {
			for (const year of years.slice(-WINDOW)) {
				assert.isAtLeast(year.poolOvr, MIN_POOL_OVR, `season ${year.season}`);
				assert.isAtMost(year.poolOvr, MAX_POOL_OVR, `season ${year.season}`);
			}
		});
	},
);

const windows = (years: Year[]) => ({
	first: (pick: (year: Year) => number) =>
		mean(years.slice(0, WINDOW).map(pick)),
	final: (pick: (year: Year) => number) => mean(years.slice(-WINDOW).map(pick)),
});

const sortedTeams = async () =>
	(await readAllRecords("collegeTeams")).sort((a, b) => a.ctid - b.ctid);

const weekBytes = async () => {
	const weeks = await idb.league.getAll("collegeWeeks");
	const bytes = weeks.flatMap((week) =>
		Object.values(week).map((value) =>
			ArrayBuffer.isView(value) ? value.byteLength : 0,
		),
	);
	return { count: weeks.length, bytes: bytes.reduce((sum, b) => sum + b, 0) };
};

describe.skipIf(!envFlag("COLLEGE_SIM"))(
	"ten played years of the college world",
	() => {
		const years: Year[] = [];
		let built: CollegeTeam[] = [];
		let teams: CollegeTeam[] = [];
		let stored = { count: 0, bytes: 0 };

		const playYear = async (season: number) => {
			g.setWithoutSavingToDB("season", season);
			g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
			await onSeasonOver(season);
			await settled();
			await commitPending();
			teams = await sortedTeams();
			years.push(await measure(season + 1, teams));
		};

		beforeAll(async () => {
			await openFakeLeague(PLAYED_LID);
			await resetCache({});
			local.playerBioInfo = await loadNames();
			g.setWithoutSavingToDB(
				"scoutingSeed",
				envInteger("COLLEGE_SIM_SEED") ?? DEFAULT_SEED,
			);
			g.setWithoutSavingToDB("collegeLeague", true);
			const started = performance.now();
			await buildWorld(START);
			await commitPending();
			const builtIn = (performance.now() - started) / 1000;
			built = await sortedTeams();
			for (let year = 0; year < PLAYED_YEARS; year++) {
				await playYear(START + year);
			}
			const seconds = (performance.now() - started) / 1000 - builtIn;
			stored = await weekBytes();
			const { first, final } = windows(years);
			const moved = (pick: (year: Year) => number) =>
				(final(pick) - first(pick)).toFixed(3);
			const weakest = Math.min(...years.map((y) => y.prestigeCorrelation));
			console.log(
				`played college world: built in ${builtIn.toFixed(1)} s, ${PLAYED_YEARS} seasons in ${seconds.toFixed(1)} s, ${stored.count} week records of ${(stored.bytes / MEGABYTE).toFixed(1)} MB in all`,
			);
			const shares = years.map((y) => y.transferShare * PERCENT);
			console.log(
				`players who changed program in a played year: ${Math.min(...shares).toFixed(1)}% to ${Math.max(...shares).toFixed(1)}%`,
			);
			console.log(
				`last ${WINDOW} years against the first ${WINDOW}: age ${moved((y) => y.age)}, starters ${moved((y) => y.starterOvr)}, all ${moved((y) => y.allOvr)}, prestige ${weakest.toFixed(2)} or more`,
			);
		}, TIMEOUT);

		afterAll(() => {
			discardPending();
			closeFakeLeague();
		});

		test("rosters stay on the position plan", () => {
			for (const year of years) {
				assert.deepStrictEqual(year.shortRosters, [], `season ${year.season}`);
			}
		});

		test("with coaches hired and fired, a share of the players changes program every year", () => {
			for (const year of years) {
				assert.isAtLeast(year.transferShare, MIN_TRANSFER_SHARE);
				assert.isAtMost(year.transferShare, MAX_TRANSFER_SHARE);
			}
		});

		test("age and overall do not drift", () => {
			const { first, final } = windows(years);
			assert.closeTo(
				final((y) => y.age),
				first((y) => y.age),
				AGE_TOLERANCE,
			);
			assert.closeTo(
				final((y) => y.starterOvr),
				first((y) => y.starterOvr),
				STARTER_OVR_TOLERANCE,
			);
			assert.closeTo(
				final((y) => y.allOvr),
				first((y) => y.allOvr),
				ALL_OVR_TOLERANCE,
			);
		});

		test("better programs keep better starters while prestige follows results", () => {
			for (const year of years) {
				assert.isAbove(
					year.prestigeCorrelation,
					MIN_PRESTIGE_CORRELATION,
					`season ${year.season}`,
				);
			}
		});

		test("prestige moves with results and stays on its scale", () => {
			const moves = teams.map((team, i) =>
				Math.abs(team.prestige - built[i]!.prestige),
			);
			assert.isAbove(Math.max(...moves), 0);
			assert.isAtMost(Math.max(...moves), MAX_PRESTIGE_MOVE);
			for (const team of teams) {
				assert.isAtLeast(team.prestige, 0);
				assert.isAtMost(team.prestige, 100);
			}
		});

		test("every program has a line of history for every played season", () => {
			for (const team of teams) {
				assert.lengthOf(team.history, PLAYED_WARMUP_SEASONS + PLAYED_YEARS);
			}
		});

		test("only the last four seasons keep their weeks", () => {
			assert.strictEqual(stored.count, KEPT_WEEK_SEASONS * SEASON_WEEKS);
		});

		test("coaches change, and not at every program", () => {
			const changed = teams.filter(
				(team, i) =>
					team.regime !== built[i]!.regime && team.regime.startSeason > START,
			);
			assert.isAbove(changed.length, 0);
			assert.isBelow(changed.length, teams.length);
		});
	},
);
