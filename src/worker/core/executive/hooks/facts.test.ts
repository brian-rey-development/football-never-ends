import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import { OCCASION_FACTS } from "../text/quotes/frames.ts";
import { lintFactValues } from "../text/quotes/generate.ts";
import { meetsRequirements } from "../text/quotes/requirements.ts";
import {
	aftermathFacts,
	deadlineFacts,
	draftFacts,
	injuryPhrase,
	playerFacts,
	recordText,
	signingFacts,
	teamFacts,
	tradeFacts,
	type TradeAsset,
} from "./facts.ts";

const PLAYER = { firstName: "Ty", lastName: "Okafor", pos: "WR", age: 24 };

const player = (
	last: string,
	value: number,
	pos = "WR",
	age = 25,
): TradeAsset => ({
	kind: "player",
	name: { first: "Al", last },
	pos,
	age,
	value,
});

const pick = (round: number, season: number | string): TradeAsset => ({
	kind: "pick",
	round,
	season,
});

const recordChanged = (facts: Record<string, string | undefined>) =>
	meetsRequirements(facts)(["recordChanged"]);

describe("records", () => {
	test("record text has ties only when there were some", () => {
		assert.strictEqual(recordText({ won: 9, lost: 8 }), "9-8");
		assert.strictEqual(recordText({ won: 9, lost: 8, tied: 0 }), "9-8");
		assert.strictEqual(recordText({ won: 9, lost: 7, tied: 1 }), "9-7-1");
	});

	test("recordChanged agrees with the two record strings", () => {
		const base = {
			phase: PHASE.REGULAR_SEASON,
			season: 2030,
			region: "Denver",
		};
		const same = teamFacts({
			...base,
			current: { won: 5, lost: 2 },
			lastSeason: { won: 5, lost: 2 },
		});
		const different = teamFacts({
			...base,
			current: { won: 5, lost: 2 },
			lastSeason: { won: 9, lost: 8 },
		});
		assert.isFalse(recordChanged(same));
		assert.isTrue(recordChanged(different));
	});

	test("the current record needs a game played in season", () => {
		const facts = teamFacts({
			phase: PHASE.REGULAR_SEASON,
			season: 2030,
			region: "Denver",
			current: { won: 0, lost: 0 },
			lastSeason: { won: 9, lost: 8 },
		});
		assert.isUndefined(facts.record);
		assert.strictEqual(facts.recordLastSeason, "9-8");
	});

	test("the offseason has no current record, and final forces one", () => {
		const input = {
			phase: PHASE.FREE_AGENCY,
			season: 2030,
			region: "Denver",
			current: { won: 10, lost: 7 },
			lastSeason: { won: 10, lost: 7 },
		};
		assert.isUndefined(teamFacts(input).record);
		assert.strictEqual(teamFacts({ ...input, final: true }).record, "10-7");
	});

	test("nothing is produced for a missing record", () => {
		const facts = teamFacts({
			phase: PHASE.REGULAR_SEASON,
			season: 2030,
			region: "Denver",
		});
		assert.deepEqual(facts, { teamRegion: "Denver" });
	});
});

describe("trade facts", () => {
	const base = { partnerRegion: "Seattle" };

	test("the best received player is chosen by value", () => {
		const facts = tradeFacts({
			...base,
			received: [player("Low", 50), player("High", 80, "QB", 29)],
			sent: [],
		});
		assert.strictEqual(facts.playerLastName, "High");
		assert.strictEqual(facts.playerName, "Al High");
		assert.strictEqual(facts.position, "QB");
		assert.strictEqual(facts.playerAge, "29");
	});

	test("picks received are never named as sent", () => {
		const facts = tradeFacts({
			...base,
			received: [player("High", 80), pick(1, 2031)],
			sent: [],
		});
		assert.isUndefined(facts.round);
		assert.isUndefined(facts.pickSeason);
	});

	test("the earliest-round pick sent names the round and season", () => {
		const facts = tradeFacts({
			...base,
			received: [player("High", 80)],
			sent: [pick(4, 2031), pick(2, 2032), player("Out", 70)],
		});
		assert.strictEqual(facts.round, "second");
		assert.strictEqual(facts.pickSeason, "2032");
	});

	test("a trade of picks only yields player-free facts that pass the lint list", () => {
		const facts = tradeFacts({
			...base,
			received: [pick(1, 2031)],
			sent: [pick(3, 2031)],
		});
		assert.isUndefined(facts.playerName);
		assert.isUndefined(facts.position);
		assert.doesNotThrow(() => lintFactValues(facts, "male"));
	});

	test("a round with no ordinal word and a fantasy pick yield no pick facts", () => {
		for (const bad of [
			pick(11, 2031),
			pick(2, "fantasy"),
			pick(2, "expansion"),
		]) {
			const facts = tradeFacts({
				...base,
				received: [player("High", 80)],
				sent: [bad],
			});
			assert.isUndefined(facts.round);
			assert.isUndefined(facts.aRound);
			assert.isUndefined(facts.pickSeason);
		}
	});

	test("an unusable early pick does not hide a usable later one", () => {
		const facts = tradeFacts({
			...base,
			received: [],
			sent: [pick(1, "fantasy"), pick(3, 2031)],
		});
		assert.strictEqual(facts.round, "third");
	});

	test("the partner gm is named only when there is one", () => {
		const input = { ...base, received: [player("High", 80)], sent: [] };
		const withGm = tradeFacts({
			...input,
			partnerGm: { firstName: "Dana", lastName: "Reyes" },
		});
		assert.strictEqual(withGm.partnerGmFirst, "Dana");
		assert.strictEqual(withGm.partnerGmLast, "Reyes");
		const without = tradeFacts(input);
		assert.isUndefined(without.partnerGmFirst);
		assert.strictEqual(without.partnerRegion, "Seattle");
	});

	test("priorDeals is never produced", () => {
		const facts = tradeFacts({
			...base,
			received: [player("High", 80)],
			sent: [],
			partnerGm: { firstName: "Dana", lastName: "Reyes" },
		});
		assert.isUndefined(facts.priorDeals);
	});
});

describe("other occasions", () => {
	test("contractYears outside 1 to 5 is omitted", () => {
		const years = (n: number) =>
			signingFacts({ player: PLAYER, contractYears: n }).contractYears;
		assert.strictEqual(years(1), "one");
		assert.strictEqual(years(5), "five");
		assert.isUndefined(years(0));
		assert.isUndefined(years(6));
	});

	test("draft facts carry the pick made", () => {
		const facts = draftFacts({
			player: PLAYER,
			round: 2,
			pickNumber: 41,
			season: 2030,
		});
		assert.strictEqual(facts.round, "second");
		assert.strictEqual(facts.pickNumber, "41");
		assert.strictEqual(facts.pickSeason, "2030");
		assert.strictEqual(facts.playerLastName, "Okafor");
	});

	test("deadline facts pick the weakest position and break ties by order", () => {
		const roster = [
			{ pos: "QB", ovr: 70 },
			{ pos: "QB", ovr: 50 },
			{ pos: "RB", ovr: 65 },
			{ pos: "TE", ovr: 55 },
			{ pos: "LB", ovr: 55 },
			{ pos: "K", ovr: 10 },
		];
		assert.strictEqual(deadlineFacts({ roster }).position, "TE");
	});

	test("deadline facts without a roster have no position", () => {
		assert.isUndefined(deadlineFacts({ roster: [] }).position);
	});

	test("aftermath facts carry only the aftermath keys", () => {
		const facts = aftermathFacts({
			playerName: "Ty Okafor",
			lastName: "Okafor",
			phrase: "the torn ACL",
		});
		assert.deepEqual(facts, {
			aftermath: "the torn ACL",
			playerName: "Ty Okafor",
			playerLastName: "Okafor",
		});
	});

	test("injury phrases are lowercase noun phrases that keep acronyms", () => {
		assert.strictEqual(injuryPhrase("Torn ACL"), "the torn ACL");
		assert.strictEqual(injuryPhrase("Sprained Ankle"), "the sprained ankle");
		assert.strictEqual(injuryPhrase("Concussion"), "the concussion");
	});
});

describe("the fact contract", () => {
	const keysOf = (facts: object) => Object.keys(facts);
	const subset = (facts: object, allowed: readonly string[]) =>
		keysOf(facts).every((key) => allowed.includes(key));

	test("every builder output stays inside its occasion", () => {
		const team = {
			phase: PHASE.REGULAR_SEASON,
			season: 2030,
			region: "Denver",
			current: { won: 5, lost: 2 },
			lastSeason: { won: 9, lost: 8 },
		};
		const trade = {
			...teamFacts(team),
			...tradeFacts({
				partnerRegion: "Seattle",
				received: [player("High", 80)],
				sent: [pick(1, 2031)],
				partnerGm: { firstName: "Dana", lastName: "Reyes" },
			}),
		};
		const draft = {
			...teamFacts({ ...team, phase: PHASE.AFTER_DRAFT }),
			...draftFacts({ player: PLAYER, round: 1, pickNumber: 3, season: 2030 }),
		};
		const signing = {
			...teamFacts(team),
			...signingFacts({ player: PLAYER, contractYears: 3 }),
		};
		const deadline = {
			...teamFacts(team),
			...deadlineFacts({ roster: [{ pos: "QB", ovr: 60 }] }),
		};
		const seasonEnd = teamFacts({ ...team, final: true });
		assert.isTrue(subset(trade, OCCASION_FACTS.tradeCompleted));
		assert.isTrue(subset(draft, OCCASION_FACTS.draftNight));
		assert.isTrue(subset(signing, OCCASION_FACTS.signing));
		assert.isTrue(subset(deadline, OCCASION_FACTS.tradeDeadline));
		assert.isTrue(subset(seasonEnd, OCCASION_FACTS.seasonEnd));
	});

	test("player facts alone have name, last name, age and position", () => {
		assert.deepEqual(keysOf(playerFacts(PLAYER)).toSorted(), [
			"playerAge",
			"playerLastName",
			"playerName",
			"position",
		]);
	});
});
