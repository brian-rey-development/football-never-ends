import { expect, test } from "vitest";
import { publicEstimate } from "./attributes/reading.ts";
import { ditherOf } from "./decisionKnobs.ts";
import { TOPIC_CODE } from "../meetings/spec.ts";
import { executiveRng, jobRng, meetingRng, talentRng } from "./rng.ts";

const SEED = 42;
const EID = 5;
const FIRST_DRAWS = 3;

const draws = (rng: () => number) =>
	Array.from({ length: FIRST_DRAWS }, () => rng());

// Taken from the code before the streams moved into @fne/kernel, since a saved league replays these numbers
const PINNED = {
	identity: [0.732463427586481, 0.3469917143229395, 0.8064264978747815],
	traits: [0.9608131221029907, 0.47242602752521634, 0.6423925838898867],
	voice: [0.3228748992551118, 0.8649470894597471, 0.3740641011390835],
	quotes: [0.53913743654266, 0.7877246723510325, 0.5240977564826608],
	archetype: [0.6737086996436119, 0.5033774052280933, 0.8386745594907552],
} as const;

test("the added head coach attributes have a stream of their own", () => {
	expect(draws(executiveRng(SEED, EID, "coachExtraTraits"))).toEqual([
		0.7445139372721314, 0.6069197824690491, 0.8950593480840325,
	]);
});

test.each(Object.entries(PINNED))(
	"the %s stream replays the numbers it always had",
	(purpose, expected) => {
		const rng = executiveRng(SEED, EID, purpose as keyof typeof PINNED);
		expect(draws(rng)).toEqual(expected);
	},
);

test("the job stream of a season replays the numbers it always had", () => {
	expect(draws(jobRng(SEED, EID, 2030))).toEqual([
		0.7869719713926315, 0.28239660640247166, 0.8457613848149776,
	]);
});

test("the meeting stream of a topic replays the numbers it always had", () => {
	expect(draws(meetingRng(SEED, EID, 2030, 4, TOPIC_CODE.budget))).toEqual([
		0.8881823203992099, 0.28898846404626966, 0.08719812426716089,
	]);
});

test("the public reading of a person replays the number it always had", () => {
	expect(publicEstimate(0.6, SEED, EID, "passing", 2)).toBe(0.5932097252067685);
});

test("the contract nudge of a player replays the numbers it always had", () => {
	expect([ditherOf(1), ditherOf(77)]).toEqual([
		0.6180339867714792, 0.5886169814039022,
	]);
});

test("the talent evaluation of a player has a stream per coach and season", () => {
	expect(draws(talentRng(SEED, EID, 2030, 9))).toEqual([
		0.5991811982821673, 0.5630744025111198, 0.9364888709969819,
	]);
});
