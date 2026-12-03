import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PHASE } from "../common/constants.ts";
import type { Player, PlayerWithoutKey } from "../common/types/player.ts";
import { envFlag, envInteger } from "./engine/calibrationNode.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	readWaitingPlayers,
} from "../worker/core/college/io/db.ts";
import { leavesNow, PLAN_POSITIONS } from "@fne/college";
import {
	collegeShare,
	draftContextFor,
	UNDRAFTED_PER_TEAM,
} from "../worker/core/college/io/draftContext.ts";
import {
	takeDraftClass,
	takeUndrafted,
} from "../worker/core/college/runtime/handover.ts";
import { runOffseason } from "../worker/core/college/runtime/offseason.ts";
import { buildWorld } from "../worker/core/college/runtime/world.ts";
import genPlayersWithoutSaving from "../worker/core/draft/genPlayersWithoutSaving.ts";
import { basePoolSize } from "../worker/core/college/draft/poolSize.ts";
import g from "../worker/util/g.ts";
import local from "../worker/util/local.ts";
import { loadNames } from "../worker/util/loadNames.ts";
import { closeFakeLeague, openFakeLeague } from "./fakeLeague.ts";
import { resetCache } from "./helpers.ts";

const LID = 7816;
const START = 2026;
const DEFAULT_YEARS = 8;
const DEFAULT_SEED = 20261204;
const GENERATED_CLASSES = 24;
const GENERATOR_SEED = 2026;
const TIMEOUT = 1_800_000;

// Real drafts of 2015 to 2024 by draft year minus birth year, from the spec's evidence. The game labels a draft by the season that just ended, and it is held in the calendar year after, so the real count is the age in the rookie season.
const REAL_AGE_SHARES = { young: 0.1, at22: 0.3, at23: 0.38, old: 0.21 };
const AGE_TOLERANCE = 0.08;
// A generated class holds 37 players more than a draft takes and a college pool 19, so the two are compared over the 224 a draft takes
const DRAFT_SIZE = 224;
const DRAFTED_SLOTS = [10, 22, 32, 64, 96];
const DRAFTED_TOLERANCE = 1.5;
const BEST_TOLERANCE = 4;
const STARS_TOLERANCE = 1.2;
const OVR_TOLERANCE = 2;
const POT_TOLERANCE = 3;
const POSITION_TOLERANCE = 0.04;
// A stretch of the draft, such as its first round, against the same stretch of a generated class
const SLOT_TOLERANCE = 3.5;
// Kickers and punters are four or five players a class, so their mean moves more than this allows for
const POSITION_OVR_TOLERANCE = 5;
const RARE_POSITIONS = ["K", "P"];
// The yearly mean overall of a class moves, and must not move more than this around its own mean
const MAX_YEAR_SPREAD = 2.5;

type Class = {
	season: number;
	size: number;
	ovr: number;
	pot: number;
	early: number;
	ages: Record<keyof typeof REAL_AGE_SHARES, number>;
	positions: Record<string, number>;
	positionOvr: Record<string, number>;
	leaverOvr: Record<string, number>;
	leaverCount: Record<string, number>;
	redshirted: number;
	undrafted: number;
	undraftedOvr: number;
	slots: Slot[];
	best: number;
	stars: number;
};

// A stretch of a class ranked by overall and potential together, which is about the order a draft takes it in
type Slot = { ovr: number; pot: number };

const SLOT_ENDS = [10, 32, 64, 128, 224, Infinity];
const SLOT_NAMES = ["1-10", "11-32", "33-64", "65-128", "129-224", "225+"];

type Row = Player | PlayerWithoutKey;

const mean = (values: number[]) =>
	values.length === 0
		? 0
		: values.reduce((sum, value) => sum + value, 0) / values.length;

const lastOf = (p: Row) => p.ratings.at(-1)!;

const share = (rows: Row[], test: (p: Row) => boolean) =>
	rows.length === 0 ? 0 : rows.filter(test).length / rows.length;

const agesOf = (rows: Row[], season: number) => {
	const age = (p: Row) => season + 1 - p.born.year;
	return {
		young: share(rows, (p) => age(p) <= 21),
		at22: share(rows, (p) => age(p) === 22),
		at23: share(rows, (p) => age(p) === 23),
		old: share(rows, (p) => age(p) >= 24),
	};
};

const positionsOf = (rows: Row[]) =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [
			pos,
			share(rows, (p) => lastOf(p).pos === pos),
		]),
	);

const byPosition = <T>(rows: Row[], read: (rows: Row[]) => T) =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [
			pos,
			read(rows.filter((p) => lastOf(p).pos === pos)),
		]),
	);

const worthOf = (p: Row) => lastOf(p).ovr + lastOf(p).pot;

const slotsOf = (rows: Row[]): Slot[] => {
	const ranked = [...rows].sort((a, b) => worthOf(b) - worthOf(a));
	return SLOT_ENDS.map((end, i) => {
		const stretch = ranked.slice(SLOT_ENDS[i - 1] ?? 0, end);
		return {
			ovr: mean(stretch.map((p) => lastOf(p).ovr)),
			pot: mean(stretch.map((p) => lastOf(p).pot)),
		};
	});
};

const meanSlots = (classes: Slot[][]): Slot[] =>
	SLOT_ENDS.map((_, i) => ({
		ovr: mean(classes.map((slots) => slots[i]!.ovr)),
		pot: mean(classes.map((slots) => slots[i]!.pot)),
	}));

const meanOvr = (rows: Row[]) => mean(rows.map((p) => lastOf(p).ovr));

const leaversOf = async (season: number) => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch.filter((p) => leavesNow(p, season)));
	});
	return rows;
};

const waitingAs = async (kind: "pool" | "undrafted") =>
	(await readWaitingPlayers()).filter(
		(p) => p.collegeCareer!.left!.as === kind,
	);

// A prospect who would start for most pro teams as a rookie
const STAR_OVR = 70;

const bestOf = (rows: Row[]) => Math.max(...rows.map((p) => lastOf(p).ovr));

const starsOf = (rows: Row[]) =>
	rows.filter((p) => lastOf(p).ovr >= STAR_OVR).length;

const measure = async (season: number, leavers: Player[]): Promise<Class> => {
	const pool = await waitingAs("pool");
	const undrafted = await waitingAs("undrafted");
	return {
		season,
		size: pool.length,
		ovr: mean(pool.map((p) => lastOf(p).ovr)),
		pot: mean(pool.map((p) => lastOf(p).pot)),
		early: share(pool, (p) => !leavesNow(p as Player, season)),
		ages: agesOf(pool, season),
		positions: positionsOf(pool),
		positionOvr: byPosition(pool, meanOvr),
		leaverOvr: byPosition(leavers, meanOvr),
		leaverCount: byPosition(leavers, (rows) => rows.length),
		redshirted: share(pool, (p) => (p as Player).collegeCareer!.redshirted),
		slots: slotsOf(pool),
		undrafted: undrafted.length,
		undraftedOvr: mean(undrafted.map((p) => lastOf(p).ovr)),
		best: bestOf(pool),
		stars: starsOf(pool),
	};
};

const playYear = async (season: number) => {
	g.setWithoutSavingToDB("season", season);
	g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
	const leavers = await leaversOf(season);
	await runOffseason(season, { draft: await draftContextFor(season) });
	const measured = await measure(season, leavers);
	await takeDraftClass(season);
	await takeUndrafted(season);
	await commitPending();
	return measured;
};

// The generator draws from the global stream, which is seeded here so that both sides of every comparison repeat
const generatedClasses = async () => {
	const original = Math.random;
	Math.random = makeSeededRandom(GENERATOR_SEED);
	try {
		const classes: PlayerWithoutKey[][] = [];
		for (let i = 0; i < GENERATED_CLASSES; i++) {
			classes.push(await genPlayersWithoutSaving(g.get("season"), []));
		}
		return classes;
	} finally {
		Math.random = original;
	}
};

const pct = (value: number) => `${(100 * value).toFixed(0)}%`;

describe.skipIf(!envFlag("COLLEGE_SIM"))(
	"the draft classes the college world supplies",
	() => {
		const classes: Class[] = [];
		let generated: PlayerWithoutKey[] = [];
		let generatedSlots: Slot[] = [];
		let collegeSlots: Slot[] = [];
		let generatedTop = { best: 0, highest: 0, stars: 0 };

		const over = (pick: (c: Class) => number) => mean(classes.map(pick));

		beforeAll(async () => {
			await openFakeLeague(LID);
			await resetCache({});
			local.playerBioInfo = await loadNames();
			g.setWithoutSavingToDB(
				"scoutingSeed",
				envInteger("COLLEGE_SIM_SEED") ?? DEFAULT_SEED,
			);
			g.setWithoutSavingToDB("collegeLeague", true);
			g.setWithoutSavingToDB("season", START);
			const started = performance.now();
			await buildWorld(START);
			await commitPending();
			const years = envInteger("COLLEGE_DRAFT_YEARS") ?? DEFAULT_YEARS;
			for (let year = 0; year < years; year++) {
				classes.push(await playYear(START + year));
			}
			const generatedByClass = await generatedClasses();
			generated = generatedByClass.flat();
			generatedSlots = meanSlots(generatedByClass.map(slotsOf));
			generatedTop = {
				best: mean(generatedByClass.map(bestOf)),
				highest: Math.max(...generatedByClass.map(bestOf)),
				stars: mean(generatedByClass.map(starsOf)),
			};
			collegeSlots = meanSlots(classes.map((c) => c.slots));
			const seconds = (performance.now() - started) / 1000;
			console.log(
				`college draft: ${years} classes in ${seconds.toFixed(0)} s, pool of ${collegeShare(basePoolSize())} and ${UNDRAFTED_PER_TEAM * g.get("numActiveTeams")} undrafted`,
			);
			console.table(
				classes.map((c) => ({
					season: c.season,
					size: c.size,
					ovr: c.ovr.toFixed(1),
					pot: c.pot.toFixed(1),
					early: pct(c.early),
					"<=21": pct(c.ages.young),
					"22": pct(c.ages.at22),
					"23": pct(c.ages.at23),
					">=24": pct(c.ages.old),
					redshirt: pct(c.redshirted),
					undrafted: c.undrafted,
					"ud ovr": c.undraftedOvr.toFixed(1),
				})),
			);
			const generatedPositions = positionsOf(generated);
			const generatedOvr = byPosition(generated, meanOvr);
			console.log(
				`generated: ovr ${mean(generated.map((p) => lastOf(p).ovr)).toFixed(1)}, pot ${mean(generated.map((p) => lastOf(p).pot)).toFixed(1)}; college: ovr ${over((c) => c.ovr).toFixed(1)}, pot ${over((c) => c.pot).toFixed(1)}`,
			);
			console.log(
				`best player of a class: college ${over((c) => c.best).toFixed(1)} (highest ${Math.max(...classes.map((c) => c.best))}, by year ${classes.map((c) => c.best).join(" ")}), generated ${generatedTop.best.toFixed(1)} (highest ${generatedTop.highest}); players of ${STAR_OVR} or more in a class: college ${over((c) => c.stars).toFixed(1)}, generated ${generatedTop.stars.toFixed(1)}`,
			);
			console.table(
				SLOT_NAMES.map((slot, i) => ({
					slot,
					"college ovr": collegeSlots[i]!.ovr.toFixed(1),
					"generated ovr": generatedSlots[i]!.ovr.toFixed(1),
					"college pot": collegeSlots[i]!.pot.toFixed(1),
					"generated pot": generatedSlots[i]!.pot.toFixed(1),
				})),
			);
			console.table(
				PLAN_POSITIONS.map((pos) => ({
					pos,
					college: pct(over((c) => c.positions[pos]!)),
					generated: pct(generatedPositions[pos]!),
					"college ovr": over((c) => c.positionOvr[pos]!).toFixed(1),
					"generated ovr": generatedOvr[pos]!.toFixed(1),
					seniors: over((c) => c.leaverCount[pos]!).toFixed(0),
					"senior ovr": over((c) => c.leaverOvr[pos]!).toFixed(1),
				})),
			);
		}, TIMEOUT);

		afterAll(() => {
			discardPending();
			closeFakeLeague();
		});

		test("every class fills the room the pro league has, and its undrafted class", () => {
			for (const c of classes) {
				assert.strictEqual(c.size, collegeShare(basePoolSize()), `${c.season}`);
				assert.strictEqual(
					c.undrafted,
					UNDRAFTED_PER_TEAM * g.get("numActiveTeams"),
					`${c.season}`,
				);
			}
		});

		test("a class is as good as a generated class in overall and potential", () => {
			assert.closeTo(
				over((c) => c.ovr),
				mean(generated.map((p) => lastOf(p).ovr)),
				OVR_TOLERANCE,
			);
			assert.closeTo(
				over((c) => c.pot),
				mean(generated.map((p) => lastOf(p).pot)),
				POT_TOLERANCE,
			);
		});

		test("the players a draft takes are as good as those of a generated class", () => {
			const drafted = (slots: Slot[], pick: (slot: Slot) => number) =>
				DRAFTED_SLOTS.reduce(
					(sum, size, i) => sum + size * pick(slots[i]!),
					0,
				) / DRAFT_SIZE;
			for (const pick of [(slot: Slot) => slot.ovr, (slot: Slot) => slot.pot]) {
				assert.closeTo(
					drafted(collegeSlots, pick),
					drafted(generatedSlots, pick),
					DRAFTED_TOLERANCE,
				);
			}
		});

		test("a class has a best player and as many stars as a generated class", () => {
			assert.closeTo(
				over((c) => c.best),
				generatedTop.best,
				BEST_TOLERANCE,
			);
			assert.closeTo(
				over((c) => c.stars),
				generatedTop.stars,
				STARS_TOLERANCE,
			);
		});

		test("the mix of positions is the mix of a generated class", () => {
			const reference = positionsOf(generated);
			for (const pos of PLAN_POSITIONS) {
				assert.closeTo(
					over((c) => c.positions[pos]!),
					reference[pos]!,
					POSITION_TOLERANCE,
					pos,
				);
			}
		});

		test("every stretch of the draft is as good as the same stretch of a generated class", () => {
			SLOT_NAMES.forEach((slot, i) => {
				const [college, reference] = [collegeSlots[i]!, generatedSlots[i]!];
				assert.closeTo(college.ovr, reference.ovr, SLOT_TOLERANCE, slot);
				assert.closeTo(college.pot, reference.pot, SLOT_TOLERANCE, slot);
			});
		});

		test("every position is about as good as in a generated class", () => {
			const reference = byPosition(generated, meanOvr);
			for (const pos of PLAN_POSITIONS) {
				if (!RARE_POSITIONS.includes(pos)) {
					assert.closeTo(
						over((c) => c.positionOvr[pos]!),
						reference[pos]!,
						POSITION_OVR_TOLERANCE,
						pos,
					);
				}
			}
		});

		test("class strength varies from year to year, within a bound", () => {
			const center = over((c) => c.ovr);
			for (const c of classes) {
				assert.closeTo(c.ovr, center, MAX_YEAR_SPREAD, `${c.season}`);
			}
		});

		test("the ages of a class are the ages of real drafts", () => {
			for (const key of Object.keys(
				REAL_AGE_SHARES,
			) as (keyof typeof REAL_AGE_SHARES)[]) {
				assert.closeTo(
					over((c) => c.ages[key]),
					REAL_AGE_SHARES[key],
					AGE_TOLERANCE,
					key,
				);
			}
		});

		test("the undrafted class is weaker than the pool", () => {
			assert.isBelow(
				over((c) => c.undraftedOvr),
				over((c) => c.ovr),
			);
		});
	},
);
