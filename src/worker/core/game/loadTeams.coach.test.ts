import { afterEach, assert, beforeAll, test } from "vitest";
import { coordinatorsOf, makeCoach } from "../../../test/gmFixtures.ts";
import { idb } from "../../db/idb.ts";
import {
	genLeague,
	initGameSim,
} from "../../../test/engine/calibrationLeague.ts";
import { type TeamGameSim, TENDENCY_SD } from "@fne/football/sim";
import { setTraitMode } from "../executive/testing/switches.ts";
import { resetExecutiveState } from "../executive/index.ts";
import loadTeams from "./loadTeams.ts";
import { OFFENSE_PASS_LEAN } from "../executive/testing/internals.ts";
import type { OcTraits } from "../../../common/executiveTypes.ts";

const TID = 0;
const OTHER_TID = 1;
const SD = 0.15;
const COACH_EID = 4242;
const EPSILON = 1e-9;

type Loaded = TeamGameSim & {
	player: {
		id: number;
		ovrs: Record<string, number>;
		compositeRating: Record<string, number>;
		injuryRate: number;
	}[];
};

const load = async (tid: number) =>
	(await loadTeams([tid], {}))[tid] as unknown as Loaded;

type CoordinatorTraits = Partial<Pick<OcTraits, "passingKnowledge">>;

const hireCoach = async (
	traits: Partial<ReturnType<typeof makeCoach>["traits"]>,
	offense: CoordinatorTraits = {},
) => {
	const coach = makeCoach(COACH_EID, TID);
	coach.traits = { ...coach.traits, ...traits };
	coach.scheme = { offense: "airRaid", defense: "nickel" };
	const coordinators = coordinatorsOf(coach).map((person) =>
		person.role === "oc"
			? { ...person, traits: { ...person.traits, ...offense } }
			: person,
	);
	await idb.cache.executives.addAll([coach, ...coordinators]);
	resetExecutiveState();
};

beforeAll(async () => {
	await genLeague();
});

afterEach(async () => {
	await idb.cache.executives.clear();
	const team = await idb.cache.teams.get(TID);
	if (team) {
		delete team.training;
		await idb.cache.teams.put(team);
	}
	setTraitMode("drawn");
	resetExecutiveState();
});

test("a pro team with an average coach loads exactly as without one", async () => {
	setTraitMode("neutral");
	const bare = await load(TID);
	await hireCoach({ aggressiveness: 0.9 }, { passingKnowledge: 0.9 });
	const staffed = await load(TID);
	assert.isUndefined(staffed.scheme);
	assert.isUndefined(staffed.injuryFactor);
	assert.isUndefined(staffed.penaltyFactor);
	assert.deepStrictEqual(staffed.player, bare.player);
});

test("a coach sets the pass lean and the fourth down tendency of his team", async () => {
	await hireCoach({ aggressiveness: 0.5 + SD });
	const t = await load(TID);
	assert.strictEqual(t.scheme!.passLean, OFFENSE_PASS_LEAN.airRaid);
	assert.closeTo(t.scheme!.fourthDown, TENDENCY_SD, EPSILON);
});

test("a team without a coach has no scheme and normal injuries and penalties", async () => {
	const t = await load(OTHER_TID);
	assert.isUndefined(t.scheme);
	assert.isUndefined(t.injuryFactor);
	assert.isUndefined(t.penaltyFactor);
});

test("a disciplined coach lowers how often his team is flagged", async () => {
	await hireCoach({ discipline: 0.5 + SD });
	assert.closeTo((await load(TID)).penaltyFactor!, 0.95, EPSILON);
});

test("the offensive coordinator lifts offensive composites and ovrs and leaves defense alone", async () => {
	setTraitMode("neutral");
	const bare = await load(TID);
	setTraitMode("drawn");
	await hireCoach({}, { passingKnowledge: 0.5 + SD });
	const staffed = await load(TID);
	const [before, after] = [bare.player[0]!, staffed.player[0]!];
	assert.closeTo(
		after.compositeRating.passingAccuracy!,
		before.compositeRating.passingAccuracy! * 1.01,
		EPSILON,
	);
	assert.closeTo(after.ovrs.QB!, before.ovrs.QB! * 1.005, EPSILON);
	assert.strictEqual(after.ovrs.DL, before.ovrs.DL);
	assert.strictEqual(
		after.compositeRating.tackling,
		before.compositeRating.tackling,
	);
	assert.strictEqual(
		after.compositeRating.kickingPower,
		before.compositeRating.kickingPower,
	);
});

const injuryRates = async () => {
	const { sim } = await initGameSim([TID, OTHER_TID], false);
	return sim.team[0].player.map((p) => p.injuryRate);
};

const setPlan = async (intensity: "light" | "normal" | "hard") => {
	const team = (await idb.cache.teams.get(TID))!;
	team.training = { focus: "balanced", intensity };
	await idb.cache.teams.put(team);
};

test("a hard camp raises injury rates in the game and a light one lowers them", async () => {
	await hireCoach({});
	await setPlan("normal");
	const normal = await injuryRates();
	await setPlan("hard");
	const hard = await injuryRates();
	await setPlan("light");
	const light = await injuryRates();
	assert.isAbove(normal.length, 0);
	for (const [i, rate] of normal.entries()) {
		assert.closeTo(hard[i]!, rate * 1.15, EPSILON);
		assert.closeTo(light[i]!, rate * 0.9, EPSILON);
	}
});

test("a normal camp leaves the loaded team without an injury factor", async () => {
	await hireCoach({});
	await setPlan("normal");
	assert.isUndefined((await load(TID)).injuryFactor);
});
