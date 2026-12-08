import { makeSeededRandom } from "@fne/kernel";
import { DASH } from "./dash.ts";
import { assert, describe, test } from "vitest";
import type {
	MeetingApproach,
	MeetingCounterpart,
	MeetingOutcome,
	MeetingTopic,
	PlayerStance,
} from "../../../../common/meetingsTypes.ts";
import { lintQuote } from "../text/quotes/lint.ts";
import { OWNER_ARCHETYPES } from "../kernel/ownerSpec.ts";
import { COACH_ARCHETYPES } from "../kernel/coachSpec.ts";
import { COACH_LINES } from "./lines/coach.ts";
import { GM_LINES } from "./lines/gm.ts";
import { OWNER_LINES } from "./lines/owner.ts";
import type { FactSlot, LineVariant } from "./lines/types.ts";
import { APPROACHES_BY_TOPIC, TOPICS_BY_COUNTERPART } from "./spec.ts";
import {
	candidates,
	LINE_TABLES,
	renderLine,
	slotsOf,
	type LineFacts,
} from "./text.ts";

const OUTCOMES: readonly MeetingOutcome[] = [
	"agreed",
	"agreedReluctantly",
	"refused",
	"refusedAnnoyed",
];

const STANCES: readonly PlayerStance[] = [
	"untouchable",
	"wouldListen",
	"available",
];

const ALL_FACTS: Required<LineFacts> = {
	team: "Chicago",
	rival: "Boston",
	expense: "coaching",
	rank: "twelfth",
	record: "5-5",
	lastRecord: "9-8",
	coach: "Miller",
	focus: "pass rush",
	scheme: "West Coast",
	player: "Jalen Brooks",
};

const REQUIRED: Record<MeetingTopic, readonly FactSlot[]> = {
	budget: ["team", "expense", "rank"],
	patience: ["team"],
	plan: ["team"],
	coachJob: ["team", "coach"],
	training: ["team", "focus"],
	youngPlayer: ["team", "player"],
	scheme: ["team", "scheme"],
	confidence: ["team"],
	tradeTalks: ["team", "rival"],
	grievance: ["team", "rival"],
	askPlayer: ["team", "rival", "player"],
};

const MIN_VARIANTS = 3;

const everyVariant = (): {
	counterpart: MeetingCounterpart;
	topic: MeetingTopic;
	outcome: MeetingOutcome;
	variant: LineVariant;
}[] =>
	(
		Object.entries(LINE_TABLES) as [MeetingCounterpart, typeof OWNER_LINES][]
	).flatMap(([counterpart, table]) =>
		Object.entries(table).flatMap(([topic, lines]) =>
			OUTCOMES.flatMap((outcome) =>
				lines![outcome].map((variant) => ({
					counterpart,
					topic: topic as MeetingTopic,
					outcome,
					variant,
				})),
			),
		),
	);

const sentencesOf = (text: string) =>
	text.split(/(?<=[!.?])\s+/).filter((s) => s !== "");

describe("line tables", () => {
	test("every topic of every role has lines for all four outcomes", () => {
		for (const [counterpart, topics] of Object.entries(TOPICS_BY_COUNTERPART)) {
			const table = LINE_TABLES[counterpart as MeetingCounterpart];
			for (const topic of topics) {
				for (const outcome of OUTCOMES) {
					assert.isAbove(
						table[topic]?.[outcome]?.length ?? 0,
						0,
						`${topic} ${outcome}`,
					);
				}
			}
		}
	});

	test("every variant names a known fact and nothing undefined or doubled", () => {
		for (const { variant, topic, outcome } of everyVariant()) {
			const slots = slotsOf(variant.text);
			assert.isAbove(slots.length, 0, `${topic} ${outcome}: ${variant.text}`);
			for (const slot of slots) {
				assert.property(ALL_FACTS, slot, variant.text);
				assert.include(REQUIRED[topic].concat(OPTIONAL), slot, variant.text);
			}
			assert.notMatch(variant.text, /undefined|null|\s{2}/);
			assert.notMatch(variant.text, /!/);
			assert.notMatch(variant.text, DASH);
		}
	});

	test("every sentence starts with a capital or a fact and is finished", () => {
		for (const { variant } of everyVariant()) {
			for (const sentence of sentencesOf(variant.text)) {
				assert.match(sentence, /^[A-Z{]/, variant.text);
				assert.match(sentence, /[.?]$/, variant.text);
			}
		}
	});

	test("every variant passes the quote lint apart from needing a fact in a long line", () => {
		for (const { variant } of everyVariant()) {
			const filled = variant.text.replace(
				/{(\w+)}/g,
				(_, slot: string) => ALL_FACTS[slot as FactSlot],
			);
			// A spoken reply may ask the user a question, which a press quote never does
			const issues = lintQuote(filled, Object.values(ALL_FACTS)).filter(
				(issue) => issue !== "question",
			);
			assert.deepEqual(issues, [], filled);
		}
	});

	test("no variant is repeated inside a cell", () => {
		for (const [, table] of Object.entries(LINE_TABLES)) {
			for (const lines of Object.values(table)) {
				for (const outcome of OUTCOMES) {
					const texts = lines![outcome].map((v) => v.text);
					assert.strictEqual(new Set(texts).size, texts.length);
				}
			}
		}
	});
});

const OPTIONAL: readonly FactSlot[] = [
	"record",
	"lastRecord",
	"coach",
	"player",
];

const factsFor = (topic: MeetingTopic): LineFacts =>
	Object.fromEntries(REQUIRED[topic].map((slot) => [slot, ALL_FACTS[slot]]));

describe("coverage", () => {
	test("each approach has at least three lines in every outcome with only the required facts", () => {
		const thin: string[] = [];
		for (const [counterpart, topics] of Object.entries(TOPICS_BY_COUNTERPART)) {
			for (const topic of topics) {
				const approaches: readonly MeetingApproach[] =
					APPROACHES_BY_TOPIC[topic];
				for (const approach of approaches) {
					for (const outcome of OUTCOMES) {
						const asked = topic === "askPlayer" && outcome.startsWith("agreed");
						for (const stance of asked ? STANCES : [undefined]) {
							const pool = candidates({
								counterpart: counterpart as MeetingCounterpart,
								topic,
								outcome,
								approach,
								facts: factsFor(topic),
								rng: () => 0,
								...(stance === undefined ? {} : { stance }),
							});
							if (pool.length < MIN_VARIANTS) {
								thin.push(
									`${topic} ${approach} ${outcome} ${stance ?? ""} ${pool.length}`,
								);
							}
						}
					}
				}
			}
		}
		assert.deepEqual(thin, []);
	});

	test("a GM who refuses names no stance", () => {
		for (const outcome of ["refused", "refusedAnnoyed"] as const) {
			for (const variant of GM_LINES.askPlayer![outcome]) {
				assert.isUndefined(variant.stance);
			}
		}
	});

	test("a line with a missing fact is never chosen", () => {
		const facts = { team: "Chicago", expense: "coaching", rank: "ninth" };
		for (let seed = 0; seed < 50; seed++) {
			const line = renderLine({
				counterpart: "owner",
				topic: "budget",
				outcome: "refused",
				approach: "ask",
				facts,
				form: "losing",
				rng: makeSeededRandom(seed),
			});
			assert.notMatch(line, /{|}|undefined|5-5/);
		}
	});
});

describe("renderLine", () => {
	const render = (
		seed: number,
		extra: Partial<Parameters<typeof renderLine>[0]> = {},
	) =>
		renderLine({
			counterpart: "owner",
			topic: "budget",
			outcome: "agreed",
			approach: "ask",
			archetype: "businessman",
			facts: ALL_FACTS,
			rng: makeSeededRandom(seed),
			...extra,
		});

	test("the same seed gives the same line", () => {
		assert.strictEqual(render(7), render(7));
	});

	test("the owner archetype shows up more often in lines written for it", () => {
		const share = (archetype: string) => {
			let hits = 0;
			for (let seed = 0; seed < 400; seed++) {
				if (
					render(seed, { archetype }).startsWith(
						"I've gone through your projections",
					)
				) {
					hits += 1;
				}
			}
			return hits / 400;
		};
		assert.isAbove(share("businessman"), share("championChaser") * 2);
	});

	test("every archetype of the owner and coach renders every topic and outcome", () => {
		const roles: [MeetingCounterpart, readonly string[]][] = [
			["owner", OWNER_ARCHETYPES],
			["coach", COACH_ARCHETYPES],
		];
		for (const [counterpart, archetypes] of roles) {
			for (const topic of TOPICS_BY_COUNTERPART[counterpart]) {
				for (const approach of APPROACHES_BY_TOPIC[topic]) {
					for (const archetype of archetypes) {
						for (const outcome of OUTCOMES) {
							const line = renderLine({
								counterpart,
								topic,
								outcome,
								approach,
								archetype,
								facts: ALL_FACTS,
								form: "winning",
								rng: makeSeededRandom(3),
							});
							assert.notMatch(line, /{|}|undefined|\s{2}/);
							assert.notMatch(line, DASH);
							assert.match(line, /[.?]$/);
						}
					}
				}
			}
		}
	});

	test("a GM habit leads the line when it opens a sentence", () => {
		const voice = {
			sentenceParts: 2 as const,
			formality: 0.5,
			bluntness: 0.5,
			tics: ["listen"],
			ticRate: 1,
		};
		const line = renderLine({
			counterpart: "gm",
			topic: "tradeTalks",
			outcome: "agreed",
			approach: "ask",
			facts: ALL_FACTS,
			voice,
			rng: makeSeededRandom(1),
		});
		assert.match(line, /^Listen, [A-Za-z]/);
		assert.notMatch(line, /\s{2}/);
		assert.notMatch(line, DASH);
	});

	test("a GM habit keeps the capital of a name that opens a line", () => {
		const voice = {
			sentenceParts: 2 as const,
			formality: 0.5,
			bluntness: 0.5,
			tics: ["listen"],
			ticRate: 1,
		};
		const lines = Array.from({ length: 100 }, (_, seed) =>
			renderLine({
				counterpart: "gm",
				topic: "askPlayer",
				outcome: "agreed",
				approach: "ask",
				facts: ALL_FACTS,
				stance: "untouchable",
				voice,
				rng: makeSeededRandom(seed),
			}),
		);
		assert.isTrue(
			lines.some((line) => line.startsWith("Listen, Jalen Brooks")),
		);
		assert.isFalse(lines.some((line) => line.includes("jalen")));
	});

	test("a GM's stance picks the matching line", () => {
		for (const stance of STANCES) {
			const lines = new Set<string>();
			for (let seed = 0; seed < 30; seed++) {
				lines.add(
					renderLine({
						counterpart: "gm",
						topic: "askPlayer",
						outcome: "agreed",
						approach: "ask",
						facts: ALL_FACTS,
						stance,
						rng: makeSeededRandom(seed),
					}),
				);
			}
			const expected = GM_LINES.askPlayer!.agreed.filter(
				(v) => v.stance === stance,
			).length;
			assert.isAtMost(lines.size, expected);
		}
	});

	test("the coach and owner tables stay separate objects", () => {
		assert.notStrictEqual(COACH_LINES, OWNER_LINES);
	});
});
