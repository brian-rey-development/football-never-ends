import { assert, beforeAll, beforeEach, test } from "vitest";
import { resetG, seedMathRandom } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import augmentPartialPlayer from "./augmentPartialPlayer.ts";
import develop from "./develop.ts";
import generate from "./generate.ts";
import { ovr } from "@fne/football";

const STORED_OVR = 3;
const STORED_POT = 4;
const SEED = 20261206;

beforeAll(() => {
	resetG();
});

beforeEach(() => {
	seedMathRandom(SEED);
});

const makePartial = () => {
	const p = generate(0, 25, g.get("season"), false);
	develop(p, 0);
	const partial: Record<string, unknown> & {
		ratings: Record<string, unknown>[];
	} = helpers.deepCopy(p);
	partial.pid = 1;
	return partial;
};

test("a player of the current format keeps his stored ovr and pot", async () => {
	const partial = makePartial();
	for (const row of partial.ratings) {
		row.ovr = STORED_OVR;
		row.pot = STORED_POT;
	}
	const row = (await augmentPartialPlayer(partial)).ratings.at(-1)!;
	assert.strictEqual(row.ovr, STORED_OVR);
	assert.strictEqual(row.pot, STORED_POT);
});

test("a hand-made player without ovr gets it from his ratings", async () => {
	const partial = makePartial();
	for (const row of partial.ratings) {
		delete row.ovr;
	}
	const row = (await augmentPartialPlayer(partial)).ratings.at(-1)!;
	assert.strictEqual(row.ovr, ovr(row));
});

test("a hand-made player with one name gets a first and last name", async () => {
	const partial = makePartial();
	delete partial.firstName;
	delete partial.lastName;
	partial.name = "Joe Van Buren";
	const p = await augmentPartialPlayer(partial);
	assert.strictEqual(p.firstName, "Joe");
	assert.strictEqual(p.lastName, "Van Buren");
});
