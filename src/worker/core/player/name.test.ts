import { assert, beforeAll, test } from "vitest";
import { resetG, withSeededRandom } from "../../../test/helpers.ts";
import local from "../../util/local.ts";
import { loadNames } from "../../util/loadNames.ts";
import name from "./name.ts";
import { nameFromBioInfo } from "./name.ts";

const SEEDS = 200;

beforeAll(async () => {
	resetG();
	local.playerBioInfo = await loadNames();
});

test("the synchronous name equals the name from the same seed", async () => {
	for (let seed = 1; seed <= SEEDS; seed++) {
		const fromAsync = await withSeededRandom(seed, () => name());
		const fromSync = await withSeededRandom(seed, () =>
			nameFromBioInfo(local.playerBioInfo!),
		);
		assert.deepStrictEqual(fromSync, fromAsync);
	}
});

test("a country override is honored the same way", async () => {
	for (let seed = 1; seed <= SEEDS; seed++) {
		const fromAsync = await withSeededRandom(seed, () => name("USA"));
		const fromSync = await withSeededRandom(seed, () =>
			nameFromBioInfo(local.playerBioInfo!, "USA"),
		);
		assert.deepStrictEqual(fromSync, fromAsync);
	}
});
