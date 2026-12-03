import { assert, describe, test } from "vitest";
import type {
	OwnerObjective,
	OwnerTraits,
} from "../../../../common/executiveTypes.ts";
import { SALARY_CAP_SCALE } from "../../../../common/constants.ts";
import {
	OBJECTIVE_WEIGHT,
	judgeObjectives,
	metEveryObjective,
	objectiveDeltas,
	setObjectives,
	type ObjectiveFacts,
	type SeasonResult,
} from "./objectives.ts";
import { NEUTRAL_OWNER_TRAITS } from "../kernel/ownerSpec.ts";

const TOLERANCE = 1e-9;
const CAP = 200000;
const facts = (overrides: Partial<ObjectiveFacts> = {}): ObjectiveFacts => ({
	numGames: 17,
	numTeams: 32,
	strengthRank: 16,
	numPlayoffRounds: 4,
	salaryCap: CAP,
	payroll: 170000,
	budget: true,
	...overrides,
});
const owner = (overrides: Partial<OwnerTraits>): OwnerTraits => ({
	...NEUTRAL_OWNER_TRAITS,
	...overrides,
});
const kinds = (objectives: readonly OwnerObjective[]) =>
	objectives.map((o) => o.kind);
const target = (objectives: readonly OwnerObjective[], kind: string) => {
	const found = objectives.find((o) => o.kind === kind);
	return found && "target" in found ? found.target : undefined;
};

const FAVORITE = { pid: 7, name: "Sam Rivers" };
const BEST = 1;
const WORST = 32;
const AMBITIOUS = owner({ ambition: 0.7 });
const TITLE_HUNGRY = owner({ ambition: 0.9 });
const FRUGAL = owner({ frugality: 0.8 });

describe("setObjectives wins", () => {
	test("a middle team is asked for a little under half its games", () => {
		const wins = target(setObjectives(facts(), NEUTRAL_OWNER_TRAITS), "wins");
		assert.isAtLeast(wins!, 6);
		assert.isAtMost(wins!, 8);
	});

	test("a stronger team is asked for more and a weaker one for less", () => {
		const at = (strengthRank: number) =>
			target(
				setObjectives(facts({ strengthRank }), NEUTRAL_OWNER_TRAITS),
				"wins",
			)!;
		assert.isAbove(at(BEST), at(16));
		assert.isBelow(at(WORST), at(16));
		assert.isAtMost(at(BEST), Math.round(17 * 0.8));
		assert.isAtLeast(at(WORST), Math.round(17 * 0.15));
	});

	test("an ambitious owner asks for at least as much as a norm one for the same team, and more across the league", () => {
		const all = (traits: OwnerTraits) =>
			Array.from({ length: 32 }, (_, i) =>
				target(setObjectives(facts({ strengthRank: i + 1 }), traits), "wins")!,
			);
		const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
		const norm = all(NEUTRAL_OWNER_TRAITS);
		const high = all(owner({ ambition: 1 }));
		const low = all(owner({ ambition: 0 }));
		assert.isTrue(high.every((wins, i) => wins >= norm[i]!));
		assert.isTrue(low.every((wins, i) => wins <= norm[i]!));
		assert.isAbove(sum(high), sum(low));
	});

	test("every owner asks for at least one win", () => {
		const wins = target(
			setObjectives(
				facts({ numGames: 2, strengthRank: WORST }),
				owner({ ambition: 0 }),
			),
			"wins",
		);
		assert.isAtLeast(wins!, 1);
	});

	test("a one team league does not divide by zero", () => {
		const wins = target(
			setObjectives(
				facts({ numTeams: 1, strengthRank: 1 }),
				NEUTRAL_OWNER_TRAITS,
			),
			"wins",
		);
		assert.isTrue(Number.isFinite(wins));
	});
});

describe("setObjectives playoffs and payroll", () => {
	test("a middling team under a norm owner gets only the wins goal", () => {
		const objectives = setObjectives(facts(), NEUTRAL_OWNER_TRAITS);
		assert.deepStrictEqual(kinds(objectives), ["wins"]);
	});

	test("a contender is asked to make the playoffs", () => {
		const objectives = setObjectives(
			facts({ strengthRank: 6 }),
			NEUTRAL_OWNER_TRAITS,
		);
		assert.deepStrictEqual(kinds(objectives), ["wins", "playoffRounds"]);
		assert.strictEqual(target(objectives, "playoffRounds"), 0);
	});

	test("an ambitious owner stretches to ask a team in the playoff field for the playoffs, but not a hopeless one", () => {
		const reach = setObjectives(facts({ strengthRank: 13 }), AMBITIOUS);
		assert.strictEqual(target(reach, "playoffRounds"), 0);
		const hopeless = setObjectives(facts({ strengthRank: 28 }), AMBITIOUS);
		assert.notInclude(kinds(hopeless), "playoffRounds");
	});

	test("a title hungry owner of one of the top two teams asks for the title game, and of the next two for a playoff win", () => {
		const rounds = 4;
		const top = setObjectives(facts({ strengthRank: 2 }), TITLE_HUNGRY);
		assert.strictEqual(target(top, "playoffRounds"), rounds - 1);
		const next = setObjectives(facts({ strengthRank: 4 }), TITLE_HUNGRY);
		assert.strictEqual(target(next, "playoffRounds"), 1);
		const short = setObjectives(
			facts({ strengthRank: 1, numPlayoffRounds: 1 }),
			TITLE_HUNGRY,
		);
		assert.strictEqual(target(short, "playoffRounds"), 0);
	});

	test("an ambitious owner of an elite team asks for a playoff win", () => {
		const objectives = setObjectives(facts({ strengthRank: 2 }), AMBITIOUS);
		assert.strictEqual(target(objectives, "playoffRounds"), 1);
	});

	test("a norm owner of an elite team asks only for the playoffs", () => {
		const objectives = setObjectives(
			facts({ strengthRank: 2 }),
			NEUTRAL_OWNER_TRAITS,
		);
		assert.strictEqual(target(objectives, "playoffRounds"), 0);
	});

	test("the playoff goal never asks for more rounds than the league has", () => {
		const objectives = setObjectives(
			facts({ strengthRank: 1, numPlayoffRounds: 0 }),
			AMBITIOUS,
		);
		assert.strictEqual(target(objectives, "playoffRounds"), 0);
	});

	test("only a frugal owner sets a payroll ceiling, under the cap and in whole millions", () => {
		assert.notInclude(
			kinds(setObjectives(facts(), NEUTRAL_OWNER_TRAITS)),
			"payroll",
		);
		assert.notInclude(
			kinds(setObjectives(facts(), owner({ frugality: 0.59 }))),
			"payroll",
		);
		const ceiling = target(setObjectives(facts(), FRUGAL), "payroll")!;
		assert.isBelow(ceiling, CAP);
		assert.strictEqual(ceiling % 1000, 0);
		assert.isAtLeast(ceiling, CAP * 0.85);
	});

	test("a frugality further out holds the ceiling lower", () => {
		const mild = target(
			setObjectives(facts(), owner({ frugality: 0.65 })),
			"payroll",
		)!;
		const hard = target(
			setObjectives(facts(), owner({ frugality: 0.9 })),
			"payroll",
		)!;
		assert.isBelow(hard, mild);
	});

	test("a ceiling clears the payroll by two percent of the cap, rounded up to a million", () => {
		const ceiling = target(
			setObjectives(facts({ payroll: 199500 }), FRUGAL),
			"payroll",
		)!;
		assert.strictEqual(ceiling, 204000);
		const tight = target(
			setObjectives(facts({ payroll: 194000 }), FRUGAL),
			"payroll",
		)!;
		assert.isAtLeast(tight - 194000, CAP * 0.02);
	});

	test("a team far under the frugal limit keeps the limit as the ceiling", () => {
		const ceiling = target(
			setObjectives(facts({ payroll: 120000 }), FRUGAL),
			"payroll",
		)!;
		assert.isAtLeast(ceiling, CAP * 0.85);
		assert.isBelow(ceiling, CAP);
	});

	test("a league without a budget has no payroll ceiling and no profit goal", () => {
		const rich = owner({ frugality: 0.9, ambition: 0.3 });
		assert.includeMembers(kinds(setObjectives(facts(), rich)), [
			"payroll",
			"profit",
		]);
		const kept = kinds(setObjectives(facts({ budget: false }), rich));
		assert.notInclude(kept, "payroll");
		assert.notInclude(kept, "profit");
	});

	test("never more than four objectives, never repeats a kind and keeps wins and playoffs first", () => {
		const everything = owner({
			ambition: 0.9,
			frugality: 0.9,
			patience: 0.9,
			involvement: 0.9,
		});
		const all = setObjectives(
			facts({ strengthRank: 1, fanFavorite: FAVORITE }),
			everything,
		);
		assert.lengthOf(all, 4);
		assert.deepStrictEqual(kinds(all), [
			"wins",
			"playoffRounds",
			"payroll",
			"youngStarts",
		]);
		assert.strictEqual(new Set(kinds(all)).size, all.length);
	});
});

const RESULT: SeasonResult = {
	won: 10,
	playoffRoundsWon: 1,
	payroll: 190000,
	profit: 20,
	youngStarts: 100,
	keptPids: [7],
};

describe("judgeObjectives", () => {
	const set: OwnerObjective[] = [
		{ kind: "wins", target: 10 },
		{ kind: "playoffRounds", target: 1 },
		{ kind: "payroll", target: 190000 },
		{ kind: "profit", target: 20 },
		{ kind: "youngStarts", target: 100 },
		{ kind: "keepPlayer", ...FAVORITE },
	];

	test("each kind is met at its target, a payroll at or under it", () => {
		const judged = judgeObjectives(set, RESULT);
		assert.isTrue(judged.every((o) => o.met === true));
	});

	test("each one can be missed on its own", () => {
		const judged = judgeObjectives(set, {
			won: 9,
			playoffRoundsWon: -1,
			payroll: 190001,
			profit: 19.9,
			youngStarts: 99,
			keptPids: [],
		});
		assert.isTrue(judged.every((o) => o.met === false));
	});

	test("records the season's figure beside each target, and none for a kept player", () => {
		const judged = judgeObjectives(set, { ...RESULT, playoffRoundsWon: -1 });
		const actuals = judged.map((o) => ("actual" in o ? o.actual : undefined));
		assert.deepStrictEqual(actuals, [10, -1, 190000, 20, 100, undefined]);
	});

	test("keeps the kinds and targets and does not change the input", () => {
		const judged = judgeObjectives(set, { ...RESULT, won: 12 });
		assert.deepStrictEqual(
			judged.map((o) => [o.kind, target([o], o.kind)]),
			set.map((o) => [o.kind, target([o], o.kind)]),
		);
		assert.isUndefined(set[0]!.met);
		assert.notProperty(set[0]!, "actual");
	});

	test("every objective met counts only when there were objectives", () => {
		assert.isTrue(metEveryObjective(judgeObjectives(set, RESULT)));
		assert.isFalse(metEveryObjective([]));
		assert.isFalse(metEveryObjective(set));
	});
});

describe("objectiveDeltas", () => {
	const judged = (...met: boolean[]): OwnerObjective[] => [
		{ kind: "wins", target: 10, met: met[0] },
		{ kind: "playoffRounds", target: 0, met: met[1] },
		{ kind: "payroll", target: 190000, met: met[2] },
	];

	test("nothing judged moves nothing", () => {
		assert.deepStrictEqual(
			objectiveDeltas([{ kind: "wins", target: 9 }], NEUTRAL_OWNER_TRAITS),
			{ wins: 0, playoffs: 0, money: 0 },
		);
		assert.deepStrictEqual(objectiveDeltas([], NEUTRAL_OWNER_TRAITS), {
			wins: 0,
			playoffs: 0,
			money: 0,
		});
	});

	test("a norm owner moves each component by the weight, up when met and down when missed", () => {
		assert.deepStrictEqual(
			objectiveDeltas(judged(true, false, true), NEUTRAL_OWNER_TRAITS),
			{
				wins: OBJECTIVE_WEIGHT,
				playoffs: -OBJECTIVE_WEIGHT,
				money: OBJECTIVE_WEIGHT,
			},
		);
	});

	test("ambition scales the field components and frugality the money one", () => {
		const deltas = objectiveDeltas(
			judged(true, true, true),
			owner({ ambition: 0.7, frugality: 0.25 }),
		);
		assert.closeTo(deltas.wins, OBJECTIVE_WEIGHT * 1.4, TOLERANCE);
		assert.closeTo(deltas.playoffs, OBJECTIVE_WEIGHT * 1.4, TOLERANCE);
		assert.closeTo(deltas.money, OBJECTIVE_WEIGHT * 0.5, TOLERANCE);
	});

	test("a trait far from the norm stops adding weight past the cap", () => {
		const capped = objectiveDeltas(
			judged(true, true, true),
			owner({ ambition: 1 }),
		);
		const near = objectiveDeltas(
			judged(true, true, true),
			owner({ ambition: 0.7 }),
		);
		assert.closeTo(capped.wins, near.wins, TOLERANCE);
	});

	test("met and missed objectives of one kind cancel", () => {
		const deltas = objectiveDeltas(
			[
				{ kind: "wins", target: 9, met: true },
				{ kind: "wins", target: 12, met: false },
			],
			NEUTRAL_OWNER_TRAITS,
		);
		assert.strictEqual(deltas.wins, 0);
	});

	test("profit lands in the money component, young starts and a kept player in the wins one", () => {
		const deltas = objectiveDeltas(
			[
				{ kind: "profit", target: 16, met: true },
				{ kind: "youngStarts", target: 100, met: false },
				{ kind: "keepPlayer", ...FAVORITE, met: false },
			],
			NEUTRAL_OWNER_TRAITS,
		);
		assert.closeTo(deltas.money, OBJECTIVE_WEIGHT, TOLERANCE);
		assert.closeTo(deltas.wins, -2 * OBJECTIVE_WEIGHT, TOLERANCE);
		assert.strictEqual(deltas.playoffs, 0);
	});
});

describe("setObjectives with an agreed plan", () => {
	test("a rebuild asks for fewer wins and no playoff spot", () => {
		const usual = setObjectives(facts({ strengthRank: BEST }), AMBITIOUS);
		const rebuild = setObjectives(
			facts({ strengthRank: BEST }),
			AMBITIOUS,
			"rebuild",
		);
		assert.isBelow(target(rebuild, "wins")!, target(usual, "wins")!);
		assert.notInclude(kinds(rebuild), "playoffRounds");
	});

	test("a contend plan asks a middling team for the playoffs", () => {
		const middle = facts({ strengthRank: 20 });
		assert.notInclude(
			kinds(setObjectives(middle, NEUTRAL_OWNER_TRAITS)),
			"playoffRounds",
		);
		assert.include(
			kinds(setObjectives(middle, NEUTRAL_OWNER_TRAITS, "contend")),
			"playoffRounds",
		);
	});

	test("the season after a rebuild the owner always asks for a playoff spot", () => {
		const weak = facts({ strengthRank: 28, afterRebuild: true });
		const objectives = setObjectives(weak, NEUTRAL_OWNER_TRAITS);
		const spot = objectives.find((o) => o.kind === "playoffRounds");
		assert.deepStrictEqual(spot, {
			kind: "playoffRounds",
			target: 0,
			afterRebuild: true,
		});
		const during = setObjectives(weak, NEUTRAL_OWNER_TRAITS, "rebuild");
		assert.notInclude(kinds(during), "playoffRounds");
	});

	test("an ordinary playoff goal is not marked as after a rebuild", () => {
		const spot = setObjectives(
			facts({ strengthRank: 6 }),
			NEUTRAL_OWNER_TRAITS,
		).find((o) => o.kind === "playoffRounds");
		assert.notProperty(spot!, "afterRebuild");
	});
});

describe("setObjectives trait goals", () => {
	const CAREFUL = owner({ frugality: 0.8, ambition: 0.3 });

	test("a frugal owner who is not ambitious asks for at least the expected profit, more with more frugality", () => {
		const mild = target(
			setObjectives(facts(), owner({ frugality: 0.7, ambition: 0.3 })),
			"profit",
		)!;
		const hard = target(
			setObjectives(facts(), owner({ frugality: 0.95, ambition: 0.3 })),
			"profit",
		)!;
		assert.isAtLeast(mild, 15 * (CAP / SALARY_CAP_SCALE));
		assert.isAbove(hard, mild);
		assert.isTrue(Number.isInteger(mild));
	});

	test("the profit goal scales with the salary cap", () => {
		const standard = target(setObjectives(facts(), CAREFUL), "profit")!;
		const doubled = target(
			setObjectives(facts({ salaryCap: CAP * 2 }), CAREFUL),
			"profit",
		)!;
		assert.isAtLeast(doubled, standard * 1.9);
	});

	test("an ambitious or only mildly frugal owner asks for no profit", () => {
		assert.notInclude(
			kinds(setObjectives(facts(), owner({ frugality: 0.9, ambition: 0.6 }))),
			"profit",
		);
		assert.notInclude(
			kinds(setObjectives(facts(), owner({ frugality: 0.65, ambition: 0.3 }))),
			"profit",
		);
	});

	test("a patient owner asks for young starts in proportion to the games", () => {
		const patient = owner({ patience: 0.7 });
		const full = target(setObjectives(facts(), patient), "youngStarts")!;
		const half = target(
			setObjectives(facts({ numGames: 8 }), patient),
			"youngStarts",
		)!;
		assert.isAbove(full, 0);
		assert.closeTo(half / full, 8 / 17, 0.02);
		assert.notInclude(
			kinds(setObjectives(facts(), owner({ patience: 0.6 }))),
			"youngStarts",
		);
	});

	test("an involved owner names the fan favorite and asks nothing without one", () => {
		const attached = owner({ involvement: 0.75 });
		const named = setObjectives(facts({ fanFavorite: FAVORITE }), attached);
		assert.deepStrictEqual(
			named.find((o) => o.kind === "keepPlayer"),
			{ kind: "keepPlayer", ...FAVORITE },
		);
		assert.notInclude(kinds(setObjectives(facts(), attached)), "keepPlayer");
		assert.notInclude(
			kinds(
				setObjectives(
					facts({ fanFavorite: FAVORITE }),
					owner({ involvement: 0.6 }),
				),
			),
			"keepPlayer",
		);
	});
});

describe("setObjectives rising bar", () => {
	const wins = (raiseBar: boolean, ambition: number, strengthRank = 16) =>
		target(
			setObjectives(facts({ raiseBar, strengthRank }), owner({ ambition })),
			"wins",
		)!;

	test("after a title or a clean sheet an owner of at least average ambition adds a win", () => {
		assert.strictEqual(wins(true, 0.5), wins(false, 0.5) + 1);
		assert.strictEqual(wins(true, 0.9), wins(false, 0.9) + 1);
	});

	test("an owner below average ambition keeps the bar where it was", () => {
		assert.strictEqual(wins(true, 0.4), wins(false, 0.4));
	});

	test("the bar never passes the most any owner asks for", () => {
		const most = Math.round(17 * 0.8);
		assert.isAtMost(wins(true, 1, BEST), most);
		assert.strictEqual(wins(true, 1, BEST), wins(false, 1, BEST) + 1);
		assert.isAtMost(
			target(
				setObjectives(
					facts({ strengthRank: BEST, raiseBar: true, numGames: 4 }),
					owner({ ambition: 1 }),
				),
				"wins",
			)!,
			Math.round(4 * 0.8),
		);
	});

	test("a rebuild does not raise the bar", () => {
		const raised = target(
			setObjectives(
				facts({ raiseBar: true }),
				owner({ ambition: 0.9 }),
				"rebuild",
			),
			"wins",
		)!;
		const plain = target(
			setObjectives(facts(), owner({ ambition: 0.9 }), "rebuild"),
			"wins",
		)!;
		assert.strictEqual(raised, plain);
	});
});
