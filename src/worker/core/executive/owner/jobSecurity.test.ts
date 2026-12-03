import { NEUTRAL_OWNER_TRAITS } from "../kernel/ownerSpec.ts";
import type {
	OwnerObjective,
	OwnerPlan,
	OwnerTraits,
} from "../../../../common/executiveTypes.ts";
import { assert, describe, test } from "vitest";
import { NEUTRAL_TRAITS } from "../kernel/traits.ts";
import { MOOD_RETAIN, playoffsDelta, winsDelta } from "./moodDeltas.ts";
import { fireThreshold, REBUILD_CUSHION } from "./patience.ts";
import {
	decideExits,
	EXTREME_SECURITY,
	fireBelowOf,
	fireChance,
	gmFireChance,
	GRACE_SEASONS,
	graceSeasonsOf,
	HOT_SEAT_WIN_NOW,
	marginOf,
	MAX_CHANGES,
	moodOf,
	retireChance,
	runWinPct,
	safeRunOf,
	securityOf,
	withUrgency,
	type GmReview,
	type ReviewSeason,
} from "./jobSecurity.ts";

const GAMES = 17;
const ROUNDS = 4;
const MISSED = -1;
const TOLERANCE = 1e-9;
const YOUNG = 45;
const NEVER = 1;
const ALWAYS = 0;

const season = (won: number, playoffRoundsWon = MISSED): ReviewSeason => ({
	won,
	lost: GAMES - won,
	tied: 0,
	playoffRoundsWon,
	numPlayoffRounds: ROUNDS,
});

const review = (
	eid: number,
	seasons: ReviewSeason[],
	overrides: Partial<GmReview> = {},
): GmReview => ({
	eid,
	age: YOUNG,
	seasons,
	fireRoll: ALWAYS,
	retireRoll: NEVER,
	owner: NEUTRAL_OWNER_TRAITS,
	...overrides,
});

// Seasons of an owner who set goals, marked met or missed after the playoffs
const winsGoal = (target: number, actual: number): OwnerObjective => ({
	kind: "wins",
	target,
	met: actual >= target,
	actual,
});

const playoffGoal = (target: number, actual: number): OwnerObjective => ({
	kind: "playoffRounds",
	target,
	met: actual >= target,
	actual,
});

const withGoals = (
	base: ReviewSeason,
	objectives: OwnerObjective[],
	plan?: OwnerPlan,
): ReviewSeason => ({ ...base, objectives, ...(plan ? { plan } : {}) });

const times = <T>(n: number, make: (i: number) => T) =>
	Array.from({ length: n }, (_, i) => make(i));

// A GM whose team won nothing for five years, which loses the job under any owner whatever the goals were
// Three playoff seasons with every goal met, which no owner fires after
const STEADY = times(3, () => withGoals(season(9, 0), [winsGoal(8, 9)]));
const DOOMED = times(5, () => season(0));
const WORSE_THAN_DOOMED = times(6, () => season(0));
const LOSING_RUN = [season(4), season(5), season(4)];
const COLLAPSE = [season(1), season(2)];

describe("securityOf", () => {
	test("adds the owner's wins and playoffs mood for each season", () => {
		const winsMood = (0.25 * (4 - GAMES / 2)) / (GAMES / 2);
		assert.closeTo(securityOf([season(4)]), winsMood - 0.2, TOLERANCE);
	});

	test("a title season lifts it and a missed playoff sinks it", () => {
		assert.isAbove(securityOf([season(13, ROUNDS)]), 0);
		assert.isBelow(securityOf([season(8)]), 0);
	});

	test("no seasons is a clean slate", () => {
		assert.strictEqual(securityOf([]), 0);
	});
});

describe("runWinPct", () => {
	test("reads only the last three seasons", () => {
		const seasons = [season(17), season(17), season(0), season(0), season(0)];
		assert.strictEqual(runWinPct(seasons), 0);
	});

	test("a tie is half a win", () => {
		const tied: ReviewSeason = { ...season(8), lost: 8, tied: 1 };
		assert.closeTo(runWinPct([tied]), 0.5, TOLERANCE);
	});
});

describe("fireChance", () => {
	test("a GM with no season played cannot be fired", () => {
		assert.strictEqual(fireChance([]), 0);
	});

	test("a bad start is forgiven inside the grace period", () => {
		const bad = [season(4), season(4)];
		assert.lengthOf(bad, GRACE_SEASONS);
		assert.isAbove(securityOf(bad), EXTREME_SECURITY);
		assert.strictEqual(fireChance(bad), 0);
	});

	test("a collapse costs the job inside the grace period", () => {
		assert.isAtMost(securityOf(COLLAPSE), EXTREME_SECURITY);
		assert.strictEqual(fireChance(COLLAPSE), 1);
	});

	test("a losing run after the grace period costs the job", () => {
		assert.strictEqual(fireChance(LOSING_RUN), 1);
	});

	test("nobody is fired after a playoff season", () => {
		const reached = [season(3), season(3), season(9, 0)];
		assert.isBelow(securityOf(reached), 0);
		assert.strictEqual(fireChance(reached), 0);
	});

	test("a winning run protects a GM whose mood has soured", () => {
		const winning = [season(2), season(2), season(9), season(9), season(9)];
		assert.isBelow(securityOf(winning), 0);
		assert.strictEqual(fireChance(winning), 0);
	});

	test("the chance grows as the record gets worse", () => {
		const middling = fireChance([season(8), season(8), season(8)]);
		const poor = fireChance([season(8), season(8), season(7)]);
		assert.isAtLeast(poor, middling);
		assert.isAbove(fireChance(LOSING_RUN), middling);
	});
});

describe("decideExits", () => {
	test("fires on a roll under the chance and keeps the rest under pressure", () => {
		const outcome = decideExits([
			review(1, DOOMED),
			review(2, DOOMED, { fireRoll: NEVER }),
			review(3, STEADY),
		]);
		assert.deepStrictEqual([...outcome.exits], [[1, "fired"]]);
		assert.strictEqual(outcome.pressure.get(2), 1);
		assert.strictEqual(outcome.pressure.get(3), 0);
		assert.isFalse(outcome.pressure.has(1));
	});

	test("no season sees more firings than the NFL's busiest", () => {
		const reviews = times(MAX_CHANGES + 5, (i) => review(i, DOOMED));
		const fired = [...decideExits(reviews).exits.values()];
		assert.lengthOf(fired, MAX_CHANGES);
	});

	test("when the cap bites the worst moods go first", () => {
		const reviews = times(MAX_CHANGES, (i) => review(i, DOOMED));
		const worst = review(99, WORSE_THAN_DOOMED);
		const { exits, pressure } = decideExits([...reviews, worst]);
		assert.strictEqual(exits.get(99), "fired");
		assert.isFalse(exits.has(MAX_CHANGES - 1));
		assert.strictEqual(pressure.get(MAX_CHANGES - 1), 1);
	});

	test("an old GM retires and a young one does not", () => {
		const outcome = decideExits([
			review(1, STEADY, { age: 75, retireRoll: 0.5 }),
			review(2, STEADY, { age: YOUNG, retireRoll: ALWAYS }),
		]);
		assert.deepStrictEqual([...outcome.exits], [[1, "retired"]]);
	});

	test("retirements share the offseason's room with the firings", () => {
		const fired = times(MAX_CHANGES - 1, (i) => review(i, DOOMED));
		const older = review(50, STEADY, { age: 80, retireRoll: ALWAYS });
		const younger = review(51, STEADY, { age: 70, retireRoll: ALWAYS });
		const { exits, pressure } = decideExits([...fired, younger, older]);
		assert.strictEqual(exits.size, MAX_CHANGES);
		assert.strictEqual(exits.get(50), "retired");
		assert.isFalse(exits.has(51));
		assert.strictEqual(pressure.get(51), 0);
	});

	test("a fired GM is not also counted as retired", () => {
		const outcome = decideExits([
			review(1, DOOMED, { age: 80, retireRoll: ALWAYS }),
		]);
		assert.strictEqual(outcome.exits.get(1), "fired");
	});

	test("a GM whose team made the playoffs and met every goal keeps the job", () => {
		const shielded = [...DOOMED, withGoals(season(9, 0), [winsGoal(8, 9)])];
		const outcome = decideExits([review(1, shielded)]);
		assert.strictEqual(outcome.exits.size, 0);
		assert.strictEqual(outcome.pressure.get(1), 0);
	});
});

describe("retireChance", () => {
	test("is zero through 60 and climbs with each year after", () => {
		assert.strictEqual(retireChance(60), 0);
		assert.closeTo(retireChance(64), 0.2, TOLERANCE);
		assert.strictEqual(retireChance(90), 1);
	});
});

describe("withUrgency", () => {
	test("a safe GM keeps his traits untouched", () => {
		assert.strictEqual(withUrgency(NEUTRAL_TRAITS, undefined), NEUTRAL_TRAITS);
		assert.strictEqual(withUrgency(NEUTRAL_TRAITS, 0), NEUTRAL_TRAITS);
	});

	test("a GM on the hot seat plays for this season", () => {
		const hot = withUrgency(NEUTRAL_TRAITS, 1);
		assert.closeTo(
			hot.winNow,
			NEUTRAL_TRAITS.winNow + HOT_SEAT_WIN_NOW,
			TOLERANCE,
		);
		assert.deepStrictEqual(
			{ ...hot, winNow: NEUTRAL_TRAITS.winNow },
			NEUTRAL_TRAITS,
		);
	});

	test("urgency never takes a trait past its range", () => {
		assert.strictEqual(
			withUrgency({ ...NEUTRAL_TRAITS, winNow: 0.95 }, 1).winNow,
			1,
		);
	});
});

describe("owners", () => {
	const SD = 0.15;
	const owner = (overrides: Partial<OwnerTraits>): OwnerTraits => ({
		...NEUTRAL_OWNER_TRAITS,
		...overrides,
	});
	const patient = owner({ patience: 0.5 + 2 * SD });
	const hasty = owner({ patience: 0.5 - 2 * SD });
	const ambitious = owner({ ambition: 0.5 + 2 * SD });
	const MIDDLING_RUN = [season(8), season(8), season(8)];
	// Two title seasons keep the mood near the line and a last year without the playoffs pulls it just under
	const SOURING = [season(8, ROUNDS), season(8, ROUNDS), season(8)];
	const SECOND_BAD_SEASON = [season(4), season(4)];

	test("a norm owner gives exactly the numbers the review always had", () => {
		assert.strictEqual(graceSeasonsOf(NEUTRAL_OWNER_TRAITS), GRACE_SEASONS);
		assert.strictEqual(fireBelowOf(NEUTRAL_OWNER_TRAITS), 0.2);
		assert.strictEqual(safeRunOf(NEUTRAL_OWNER_TRAITS), 0.5);
		for (const seasons of [
			LOSING_RUN,
			COLLAPSE,
			MIDDLING_RUN,
			[season(9, 1)],
		]) {
			assert.strictEqual(
				fireChance(seasons, NEUTRAL_OWNER_TRAITS),
				fireChance(seasons),
			);
		}
		const reviews = [review(1, LOSING_RUN), review(2, MIDDLING_RUN)];
		assert.deepStrictEqual(
			decideExits(reviews),
			decideExits(reviews.map((r) => ({ ...r, owner: NEUTRAL_OWNER_TRAITS }))),
		);
	});

	test("patience gives one to three seasons of grace and never leaves that range", () => {
		assert.strictEqual(graceSeasonsOf(patient), 3);
		assert.strictEqual(graceSeasonsOf(hasty), 1);
		assert.strictEqual(graceSeasonsOf(owner({ patience: 1 })), 3);
		assert.strictEqual(graceSeasonsOf(owner({ patience: 0 })), 1);
		assert.strictEqual(graceSeasonsOf(owner({ patience: 0.5 + SD })), 3);
		assert.strictEqual(graceSeasonsOf(owner({ patience: 0.5 - SD })), 1);
	});

	test("a patient owner still acts on a collapse but gives a longer bad run a third season", () => {
		assert.strictEqual(fireChance(COLLAPSE, patient), 1);
		assert.isAbove(fireChance(MIDDLING_RUN), 0);
		assert.strictEqual(fireChance(MIDDLING_RUN, patient), 0);
	});

	test("a hasty owner ends the grace after one season", () => {
		assert.strictEqual(fireChance(SECOND_BAD_SEASON), 0);
		assert.isAbove(fireChance(SECOND_BAD_SEASON, hasty), 0);
	});

	test("patience moves the mood at which the owner acts", () => {
		assert.closeTo(fireBelowOf(patient), 0.2 - 2 * 0.1, TOLERANCE);
		assert.closeTo(fireBelowOf(hasty), 0.2 + 2 * 0.1, TOLERANCE);
		const SLIGHTLY_PATIENT = owner({ patience: 0.6 });
		assert.strictEqual(graceSeasonsOf(SLIGHTLY_PATIENT), GRACE_SEASONS);
		assert.isAbove(fireChance(SOURING, hasty), fireChance(SOURING));
		assert.isAbove(fireChance(SOURING), 0);
		assert.strictEqual(fireChance(SOURING, SLIGHTLY_PATIENT), 0);
	});

	test("an ambitious owner is not satisfied by a .500 run", () => {
		assert.closeTo(safeRunOf(ambitious), 0.5 + 2 * 0.03, TOLERANCE);
		const middling = [season(9), season(9), season(9)];
		assert.strictEqual(fireChance(middling), 0);
		assert.isAbove(fireChance(middling, ambitious), 0);
	});

	test("an ambitious owner still never acts after a playoff season", () => {
		const reached = [season(9), season(9), season(9, 0)];
		assert.strictEqual(fireChance(reached, ambitious), 0);
	});

	test("the owner reaches the exit decision through the review", () => {
		const reviews = [
			review(1, SECOND_BAD_SEASON, { owner: hasty }),
			review(2, SECOND_BAD_SEASON),
		];
		const { exits } = decideExits(reviews);
		assert.deepStrictEqual([...exits], [[1, "fired"]]);
	});
});

describe("the mood an AI GM is judged by", () => {
	const owner = NEUTRAL_OWNER_TRAITS;

	test("without goals a season costs what it always cost the user's owner", () => {
		const oldMath = winsDelta(4, GAMES) + playoffsDelta(MISSED, ROUNDS);
		assert.closeTo(moodOf([season(4)], owner), oldMath, TOLERANCE);
		assert.closeTo(
			moodOf([season(4)], owner),
			securityOf([season(4)]),
			TOLERANCE,
		);
	});

	test("the mood forgets a share of what came before", () => {
		const bad = season(2);
		const good = season(9, 0);
		const later = times(6, () => good);
		const forgotten = moodOf([bad, ...later], owner) - moodOf(later, owner);
		assert.closeTo(
			forgotten,
			moodOf([bad], owner) * MOOD_RETAIN ** later.length,
			TOLERANCE,
		);
		assert.isBelow(Math.abs(forgotten), Math.abs(moodOf([bad], owner)));
	});

	test("goals met lift the mood of a record and goals missed sink it", () => {
		const record = season(9, 0);
		const met = withGoals(record, [winsGoal(8, 9)]);
		const missed = withGoals(record, [winsGoal(10, 9)]);
		assert.isAbove(moodOf([met], owner), moodOf([missed], owner));
		assert.notStrictEqual(moodOf([met], owner), moodOf([record], owner));
	});

	test("goals about money leave the AI's mood alone", () => {
		const plain = withGoals(season(9, 0), [winsGoal(8, 9)]);
		const money: OwnerObjective[] = [
			{ kind: "profit", target: 50, met: false, actual: 0 },
			{ kind: "payroll", target: 100, met: false, actual: 300 },
		];
		const withMoney = withGoals(season(9, 0), [winsGoal(8, 9), ...money]);
		assert.strictEqual(moodOf([withMoney], owner), moodOf([plain], owner));
	});

	test("a rebuild the owner agreed to lowers the line", () => {
		const plain = [season(4), season(4), season(4)];
		const rebuilding = plain.map((s) =>
			withGoals(s, [winsGoal(4, 4)], "rebuild"),
		);
		assert.closeTo(
			fireThreshold(owner, "rebuild"),
			fireThreshold(owner) - REBUILD_CUSHION,
			TOLERANCE,
		);
		assert.isAbove(marginOf(rebuilding, owner), marginOf(plain, owner));
	});
});

describe("gmFireChance", () => {
	const owner = NEUTRAL_OWNER_TRAITS;
	const hasty = { ...NEUTRAL_OWNER_TRAITS, patience: 0.2 };
	const patient = { ...NEUTRAL_OWNER_TRAITS, patience: 0.8 };

	test("a GM with no season played cannot be fired", () => {
		assert.strictEqual(gmFireChance([], owner), 0);
	});

	test("at the line the chance is certain and above it a ramp falls to nothing", () => {
		assert.strictEqual(gmFireChance(DOOMED, owner), 1);
		const chances = times(GAMES + 1, (won) =>
			gmFireChance(
				times(4, () => season(won)),
				owner,
			),
		);
		assert.isTrue(chances.some((chance) => chance > 0 && chance < 1));
		assert.deepStrictEqual(
			chances,
			chances.toSorted((a, b) => b - a),
		);
		assert.strictEqual(
			gmFireChance(
				times(4, () => season(13, 2)),
				owner,
			),
			0,
		);
	});

	test("a worse mood is a bigger chance", () => {
		const middling = gmFireChance(
			times(4, () => season(7)),
			owner,
		);
		const poor = gmFireChance(
			times(4, () => season(5)),
			owner,
		);
		assert.isAbove(poor, middling);
	});

	test("the grace period holds off everything but a mood already at the line", () => {
		const bad = times(GRACE_SEASONS, () => season(4));
		assert.isAbove(marginOf(bad, owner), 0);
		assert.strictEqual(gmFireChance(bad, owner), 0);
		const collapse = times(GRACE_SEASONS, () =>
			withGoals(season(0), [winsGoal(8, 0), playoffGoal(2, MISSED)]),
		);
		assert.isAtMost(marginOf(collapse, owner), 0);
		assert.strictEqual(gmFireChance(collapse, owner), 1);
	});

	test("a season with a playoff spot and every goal met is never one that costs the job", () => {
		const met = withGoals(season(9, 0), [winsGoal(8, 9)]);
		const run = [...DOOMED, met];
		assert.isBelow(marginOf(run, owner), 0);
		assert.strictEqual(gmFireChance(run, owner), 0);
		const missed = withGoals(season(9, 0), [winsGoal(10, 9)]);
		assert.strictEqual(gmFireChance([...DOOMED, missed], owner), 1);
		const noPlayoffs = withGoals(season(9), [winsGoal(8, 9)]);
		assert.strictEqual(gmFireChance([...DOOMED, noPlayoffs], owner), 1);
	});

	test("a season played without goals is shielded by a playoff spot alone", () => {
		const run = [...DOOMED, season(9, 0)];
		assert.isBelow(marginOf(run, owner), 0);
		assert.strictEqual(gmFireChance(run, owner), 0);
		assert.strictEqual(gmFireChance([...DOOMED, season(9)], owner), 1);
	});

	test("a rebuild the owner agreed to cuts the danger", () => {
		const bad = (plan?: OwnerPlan) =>
			times(4, () => withGoals(season(5), [winsGoal(5, 5)], plan));
		assert.isBelow(
			gmFireChance(bad("rebuild"), owner),
			gmFireChance(bad(), owner),
		);
	});

	test("patience moves the line, so a hasty owner is more dangerous than a patient one", () => {
		const run = times(4, () => season(6));
		assert.isAbove(gmFireChance(run, hasty), gmFireChance(run, patient));
	});

	test("an old bad stretch fades, so a recovered GM is safer than a GM still losing", () => {
		const recovered = [
			...times(3, () => season(1)),
			...times(5, () => season(10, 1)),
		];
		const losing = times(8, () => season(6));
		assert.isBelow(gmFireChance(recovered, owner), gmFireChance(losing, owner));
	});

	test("a strong roster that underperforms its goals is in more danger than a weak roster that meets them", () => {
		const strong = times(4, () =>
			withGoals(season(8), [winsGoal(12, 8), playoffGoal(2, MISSED)]),
		);
		const weak = times(4, () => withGoals(season(5), [winsGoal(4, 5)]));
		assert.isAbove(securityOf(strong), securityOf(weak));
		assert.isBelow(moodOf(strong, owner), moodOf(weak, owner));
		assert.isAbove(gmFireChance(strong, owner), gmFireChance(weak, owner));
	});
});
