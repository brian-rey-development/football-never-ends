import { assert, describe, test } from "vitest";
import {
	firedLetter,
	ownerLetter,
	type JobStanding,
	type LetterFacts,
	type ObjectiveFact,
	type Pick,
} from "./ownerLetter.ts";

const first: Pick = (items) => items[0]!;
const last: Pick = (items) => items.at(-1)!;

const base: LetterFacts = {
	record: "11–6",
	previous: { record: "8–9", trend: "up" },
	playoffs: "lost in the conference semifinals",
	madePlayoffs: true,
	champion: false,
	profit: "$22.4M",
	profitAmount: 22.4,
	expectedProfit: "$15M",
	expectedAmount: 15,
	deltas: { wins: 0.2, playoffs: 0.1, money: 0.05 },
	objectives: [],
	standing: "secure",
	graceEnds: 2026,
};

const losing: LetterFacts = {
	...base,
	record: "4–13",
	previous: { record: "9–8", trend: "down" },
	playoffs: "missed the playoffs",
	madePlayoffs: false,
	profit: "$8.3M",
	profitAmount: -8.3,
	deltas: { wins: -0.3, playoffs: -0.2, money: -0.2 },
	standing: "lastChance",
};

const STANDINGS: JobStanding[] = [
	"grace",
	"godMode",
	"lastChance",
	"warning",
	"shaky",
	"safe",
	"secure",
];

describe("owner letter", () => {
	test("states the record against last year, the playoffs and the profit", () => {
		for (const pick of [first, last]) {
			const text = ownerLetter(base, pick).join(" ");
			for (const fact of [
				"11–6",
				"up from 8–9",
				"conference semifinals",
				"$22.4M",
				"$15M",
			]) {
				assert.include(text, fact);
			}
		}
	});

	test("a bad season names every demand and the threat behind them", () => {
		const outlook = ownerLetter(losing, first).at(-1) ?? "";
		assert.include(outlook, "more wins, a playoff spot and a $15M profit");
		assert.include(outlook, "One more year like this and you're fired.");
	});

	test("a season that misses every goal reads furious even when the job is safe", () => {
		const mediocre: LetterFacts = {
			...losing,
			record: "9–8",
			previous: { record: "9–8", trend: "same" },
			profit: "$6.1M",
			profitAmount: 6.1,
			deltas: { wins: 0.015, playoffs: -0.2, money: -0.09 },
			standing: "safe",
		};
		const [season, outlook] = ownerLetter(mediocre, first);
		assert.include(season, "This season was a disaster.");
		assert.include(season, "9–8 for the second year in a row");
		assert.include(
			outlook,
			"Next season I expect more wins, a playoff spot and a $15M profit.",
		);
		assert.include(outlook, "my patience is gone");
	});

	test("picks among phrasings so seasons don't read the same", () => {
		assert.notDeepEqual(ownerLetter(losing, first), ownerLetter(losing, last));
	});

	test("every phrasing is a capitalized sentence without em dashes", () => {
		for (const standing of STANDINGS) {
			for (const facts of [
				base,
				losing,
				{ ...base, previous: undefined, profit: undefined },
			]) {
				for (const pick of [first, last]) {
					for (const p of ownerLetter({ ...facts, standing }, pick)) {
						assert.match(p, /^[A-Z].*\.$/);
						assert.notInclude(p, "—");
						assert.notInclude(p, "  ");
						if (facts !== losing) {
							assert.notInclude(p, ",");
						}
					}
				}
			}
		}
	});

	test("a firing gives the reason with the decision", () => {
		const [, reason] = firedLetter(
			losing,
			{ wins: -1, playoffs: -1, money: -1 },
			first,
		);
		assert.include(reason, "losing on the field and on the books");
	});
});

const winsGoal = (target: number, actual: number): ObjectiveFact => ({
	kind: "wins",
	met: actual >= target,
	target,
	actual,
	targetText: String(target),
	actualText: String(actual),
});
const spotGoal = (actual: number): ObjectiveFact => ({
	kind: "playoffRounds",
	met: actual >= 0,
	target: 0,
	actual,
	targetText: "0",
	actualText: String(actual),
});
const roundsGoal = (target: number, actual: number): ObjectiveFact => ({
	kind: "playoffRounds",
	met: actual >= target,
	target,
	actual,
	targetText: String(target),
	actualText: String(actual),
});
const ceilingGoal = (target: number, actual: number): ObjectiveFact => ({
	kind: "payroll",
	met: actual <= target,
	target,
	actual,
	targetText: `$${target / 1000}M`,
	actualText: `$${actual / 1000}M`,
});

const metAll: LetterFacts = {
	...base,
	record: "12–5",
	objectives: [winsGoal(10, 12), spotGoal(1), ceilingGoal(190000, 184000)],
};
const missedSome: LetterFacts = {
	...base,
	record: "9–8",
	previous: { record: "9–8", trend: "same" },
	playoffs: "missed the playoffs",
	madePlayoffs: false,
	deltas: { wins: 0.015, playoffs: -0.15, money: 0.0 },
	objectives: [winsGoal(10, 9), spotGoal(-1), ceilingGoal(190000, 184000)],
	standing: "safe",
};
const missedBadly: LetterFacts = {
	...losing,
	objectives: [winsGoal(10, 4), spotGoal(-1), ceilingGoal(190000, 205000)],
};

const cycling =
	(offset: number): Pick =>
	(items) => {
		calls += 1;
		return items[(calls + offset) % items.length]!;
	};
let calls = 0;

const sentencesOf = (paragraph: string) => paragraph.split(/(?<=\.) (?=[A-Z])/);
const startOf = (sentence: string) => sentence.split(" ")[0]!;

describe("owner letter objectives", () => {
	test("a letter without objectives has the two paragraphs it always had", () => {
		assert.lengthOf(ownerLetter(base, first), 2);
	});

	test("the objectives are one paragraph of one or two sentences", () => {
		for (const facts of [metAll, missedSome, missedBadly]) {
			for (const pick of [first, last]) {
				const paragraphs = ownerLetter(facts, pick);
				assert.lengthOf(paragraphs, 3);
				assert.isAtMost(sentencesOf(paragraphs[1]!).length, 2);
			}
		}
	});

	test("every objective carries its number and none of it repeats the record", () => {
		for (const pick of [first, last]) {
			const asked = ownerLetter(metAll, pick)[1]!;
			for (const fact of ["12", "10", "$184M", "$190M"]) {
				assert.include(asked, fact);
			}
			assert.notInclude(asked, "12–5");
			const missed = ownerLetter(missedBadly, pick)[1]!;
			for (const fact of ["10", "4", "$205M", "$190M"]) {
				assert.include(missed, fact);
			}
			assert.notInclude(missed, "4–13");
		}
	});

	test("a season that met every objective sounds satisfied", () => {
		for (const pick of [first, last]) {
			assert.notMatch(
				ownerLetter(metAll, pick)[1]!,
				/only|short|weren't close|far from|over the|never/,
			);
		}
	});

	test("a close miss stays measured and a bad one says how far off it was", () => {
		const near = ownerLetter(missedSome, first)[1]!;
		assert.include(near, "but we got only 9");
		assert.notMatch(near, /weren't close|far from/);
		const far = ownerLetter(missedBadly, first)[0]!;
		assert.include(far, "disaster");
		assert.match(ownerLetter(missedBadly, first)[1]!, /weren't close/);
		assert.match(ownerLetter(missedBadly, last)[1]!, /managed only 4/);
	});

	test("a payroll that held after a bad season is a mercy and one that broke is a complaint", () => {
		assert.include(
			ownerLetter(missedSome, first)[1]!,
			"though payroll stayed at $184M",
		);
		const broke: LetterFacts = {
			...metAll,
			objectives: [winsGoal(10, 12), ceilingGoal(190000, 195000)],
		};
		assert.include(ownerLetter(broke, first)[1]!, "but payroll ended at $195M");
	});

	test("the tone follows the objectives and not only the mood", () => {
		const metOnlyWins: LetterFacts = {
			...base,
			deltas: { wins: 0.02, playoffs: 0.1, money: 0.05 },
			objectives: [winsGoal(8, 10)],
		};
		assert.include(
			ownerLetter(metOnlyWins, first)[0]!,
			"That's the kind of season I expect.",
		);
	});

	test("every objective phrasing is capitalized sentences without commas or em dashes", () => {
		const sets: ObjectiveFact[][] = [
			[winsGoal(10, 12)],
			[winsGoal(10, 9)],
			[winsGoal(10, 4)],
			[spotGoal(2)],
			[spotGoal(-1)],
			[roundsGoal(1, 2)],
			[roundsGoal(1, 0)],
			[roundsGoal(2, -1)],
			[roundsGoal(2, 1)],
			[ceilingGoal(190000, 180000)],
			[ceilingGoal(190000, 195000)],
			[ceilingGoal(190000, 215000)],
			[winsGoal(10, 12), spotGoal(-1)],
			[winsGoal(10, 4), roundsGoal(1, -1), ceilingGoal(190000, 215000)],
			[winsGoal(10, 9), spotGoal(2), ceilingGoal(190000, 180000)],
		];
		for (const objectives of sets) {
			for (let offset = 0; offset < 8; offset++) {
				const [, asked] = ownerLetter({ ...base, objectives }, cycling(offset));
				assert.match(asked!, /^[A-Z][^,\u2014]*\.$/);
				assert.notInclude(asked!, "  ");
				assert.notInclude(asked!, "undefined");
				assert.isAtMost(sentencesOf(asked!).length, 2);
			}
		}
	});

	test("no two adjacent sentences start with the same word across the paragraph and its neighbors", () => {
		const records = [metAll, missedSome, missedBadly, base, losing];
		const sets: ObjectiveFact[][] = [
			[winsGoal(10, 12), spotGoal(1), ceilingGoal(190000, 184000)],
			[winsGoal(10, 9), spotGoal(-1), ceilingGoal(190000, 184000)],
			[winsGoal(10, 4), spotGoal(-1), ceilingGoal(190000, 215000)],
			[winsGoal(10, 12), ceilingGoal(190000, 195000)],
			[roundsGoal(2, 1)],
			[ceilingGoal(190000, 215000)],
			[winsGoal(9, 8)],
		];
		for (const facts of records) {
			for (const objectives of sets) {
				for (const standing of STANDINGS) {
					for (let offset = 0; offset < 12; offset++) {
						const paragraphs = ownerLetter(
							{ ...facts, objectives, standing },
							cycling(offset),
						);
						const before = sentencesOf(paragraphs[0]!).at(-1)!;
						const mine = sentencesOf(paragraphs[1]!);
						const after = sentencesOf(paragraphs[2]!)[0]!;
						const chain = [before, ...mine, after].map(startOf);
						for (let i = 1; i < chain.length; i++) {
							assert.notStrictEqual(
								chain[i],
								chain[i - 1],
								`${before} | ${mine.join(" ")} | ${after}`,
							);
						}
					}
				}
			}
		}
	});

	test("picks among phrasings for the same objectives", () => {
		const facts = { ...base, objectives: [winsGoal(10, 4)] };
		assert.notStrictEqual(
			ownerLetter(facts, first)[1],
			ownerLetter(facts, last)[1],
		);
	});

	test("a missed playoff round goal says how far the team got", () => {
		const text = ownerLetter(
			{ ...base, objectives: [roundsGoal(2, 1)] },
			first,
		)[1]!;
		assert.include(text, "1 playoff win");
		assert.include(text, "2 playoff wins");
	});
});

const profitGoal = (target: number, actual: number): ObjectiveFact => ({
	kind: "profit",
	met: actual >= target,
	target,
	actual,
	targetText: `$${target}M`,
	actualText: `$${Math.abs(actual)}M`,
});
const youngGoal = (target: number, actual: number): ObjectiveFact => ({
	kind: "youngStarts",
	met: actual >= target,
	target,
	actual,
	targetText: String(target),
	actualText: String(actual),
});
const keepGoal = (met: boolean): ObjectiveFact => ({
	kind: "keepPlayer",
	met,
	target: 1,
	actual: met ? 1 : 0,
	targetText: "1",
	actualText: String(met ? 1 : 0),
	name: "Jim Hart",
});
const titleGoal = (actual: number): ObjectiveFact => ({
	kind: "playoffRounds",
	met: actual >= 2,
	target: 2,
	actual,
	targetText: "2",
	actualText: String(actual),
	titleGame: true,
});
const rebuildOverGoal = (actual: number): ObjectiveFact => ({
	...spotGoal(actual),
	afterRebuild: true,
});

const NEW_KIND_SETS: ObjectiveFact[][] = [
	[profitGoal(20, 31)],
	[profitGoal(20, 12)],
	[profitGoal(20, -9)],
	[youngGoal(300, 410)],
	[youngGoal(300, 120)],
	[keepGoal(true)],
	[keepGoal(false)],
	[titleGoal(2)],
	[titleGoal(3)],
	[titleGoal(1)],
	[titleGoal(-1)],
	[rebuildOverGoal(0)],
	[rebuildOverGoal(-1)],
	[winsGoal(10, 4), profitGoal(20, -9), youngGoal(300, 120), keepGoal(false)],
	[
		winsGoal(10, 12),
		titleGoal(2),
		ceilingGoal(190000, 184000),
		profitGoal(20, 31),
		youngGoal(300, 410),
		keepGoal(true),
	],
];

const asked = (objectives: ObjectiveFact[], pick: Pick = first) =>
	ownerLetter({ ...base, objectives }, pick)[1]!;

describe("owner letter new objective kinds", () => {
	test("each kind quotes its own figures and the player's name", () => {
		for (const pick of [first, last]) {
			const profit = asked([profitGoal(20, 12)], pick);
			assert.include(profit, "$12M");
			assert.include(profit, "$20M");
			const loss = asked([profitGoal(20, -9)], pick);
			assert.include(loss, "$9M");
			assert.notInclude(loss, "-");
			const young = asked([youngGoal(300, 120)], pick);
			assert.include(young, "120");
			assert.include(young, "300");
			assert.include(asked([keepGoal(false)], pick), "Jim Hart");
			assert.include(asked([keepGoal(true)], pick), "Jim Hart");
		}
	});

	test("a title game goal and a rebuild that is over are worded for what they are", () => {
		assert.include(asked([titleGoal(1)]), "a trip to the title game");
		assert.include(asked([titleGoal(1)]), "went out before the title game");
		assert.include(asked([titleGoal(2)]), "got to the title game");
		assert.include(asked([titleGoal(3)]), "won the title");
		assert.include(asked([titleGoal(-1)]), "never got in");
		assert.include(
			asked([rebuildOverGoal(-1)]),
			"now that the rebuild is over",
		);
		assert.include(asked([rebuildOverGoal(0)]), "made it");
	});

	test("met goals sound satisfied and missed ones do not", () => {
		for (const pick of [first, last]) {
			for (const met of [
				[profitGoal(20, 31)],
				[youngGoal(300, 410)],
				[keepGoal(true)],
			]) {
				assert.notMatch(
					asked(met, pick),
					/\b(only|short|lost|gone|didn't|red)\b/,
				);
			}
			for (const missed of [
				[profitGoal(20, 12)],
				[youngGoal(300, 120)],
				[keepGoal(false)],
			]) {
				assert.match(asked(missed, pick), /only|short|gone|didn't|just/);
			}
		}
	});

	test("missing the new goals turns the tone and the demands", () => {
		const facts: LetterFacts = {
			...base,
			deltas: { wins: 0.2, playoffs: 0.1, money: 0.05 },
			objectives: [winsGoal(10, 12), profitGoal(30, 22), youngGoal(300, 120)],
		};
		const [season, , outlook] = ownerLetter(facts, first);
		assert.include(season, "I'm not happy with this team.");
		assert.include(outlook, "a $30M profit");
		assert.include(outlook, "300 starts for players 24 or younger");
		const oneMiss = ownerLetter(
			{ ...facts, objectives: [winsGoal(10, 12), profitGoal(30, 22)] },
			first,
		)[0]!;
		assert.include(oneMiss, "I expected more this year.");
		const kept = ownerLetter(
			{ ...facts, objectives: [winsGoal(10, 12), keepGoal(true)] },
			first,
		)[0]!;
		assert.include(kept, "That's the kind of season I expect.");
	});

	test("a title game goal that fell short is demanded again", () => {
		const facts: LetterFacts = {
			...base,
			deltas: { wins: 0.2, playoffs: 0.1, money: 0.05 },
			objectives: [winsGoal(10, 12), titleGoal(1)],
		};
		assert.include(
			ownerLetter(facts, first).at(-1)!,
			"a trip to the title game",
		);
	});

	test("every phrasing stays a clean paragraph and no two sentences in a row start alike", () => {
		for (const objectives of NEW_KIND_SETS) {
			for (const facts of [base, losing]) {
				for (const standing of STANDINGS) {
					for (let offset = 0; offset < 8; offset++) {
						const paragraphs = ownerLetter(
							{ ...facts, objectives, standing },
							cycling(offset),
						);
						const text = paragraphs[1]!;
						assert.match(text, /^[A-Z][^,—]*\.$/);
						assert.notInclude(text, "undefined");
						assert.notInclude(text, "  ");
						const chain = [
							sentencesOf(paragraphs[0]!).at(-1)!,
							...sentencesOf(text),
							sentencesOf(paragraphs[2]!)[0]!,
						].map(startOf);
						for (let i = 1; i < chain.length; i++) {
							assert.notStrictEqual(chain[i], chain[i - 1], text);
						}
					}
				}
			}
		}
	});

	test("a firing names what was missed and stays quiet when nothing was", () => {
		const mood = { wins: -1, playoffs: -1, money: -1 };
		const objectives = [winsGoal(10, 4), keepGoal(false), profitGoal(20, 3)];
		const missed = firedLetter({ ...losing, objectives }, mood, first);
		assert.lengthOf(missed, 3);
		assert.include(missed[2]!, "the 10 wins");
		assert.include(missed[2]!, "keeping Jim Hart");
		assert.include(missed[2]!, "the profit target");
		assert.lengthOf(firedLetter(losing, mood, first), 2);
	});
});
