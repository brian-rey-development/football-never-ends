import { assert, beforeAll, test } from "vitest";
import { PLAYER } from "../../../../common/constants.ts";
import { POSITIONS, DEFAULT_LEVEL } from "@fne/football";
import type { PlayerWithoutKey } from "../../../../common/types/player.ts";
import { resetG, withSeededRandom } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import { developSync, rateSync } from "./developSync.ts";
import { withSeededStream } from "@fne/college";
import develop from "../../player/develop.ts";
import generate from "../../player/generate.ts";

const PLAYERS = 300;
const AGES = [18, 19, 20, 21, 22, 23];
const LEVELS = [5, DEFAULT_LEVEL, 2 * DEFAULT_LEVEL - 1];
const FIXTURE_SEED = 9001;
const REAL_POSITIONS = POSITIONS.filter((pos) => pos !== "KR" && pos !== "PR");

const makePlayers = () =>
	withSeededStream(FIXTURE_SEED, (rng) =>
		Array.from({ length: PLAYERS }, (_, i) => {
			const age = AGES[i % AGES.length]!;
			return generate(
				PLAYER.COLLEGE,
				age,
				g.get("season") + 2,
				false,
				undefined,
				rng,
			);
		}),
	);

const nextSeason = (p: PlayerWithoutKey): PlayerWithoutKey => {
	const copy = structuredClone(p);
	const last = copy.ratings.at(-1)!;
	copy.ratings.push({ ...structuredClone(last), season: last.season + 1 });
	return copy;
};

let players: PlayerWithoutKey[];

beforeAll(() => {
	resetG();
	players = makePlayers();
});

test("the fixture covers every position", () => {
	const seen = new Set(players.map((p) => p.ratings.at(-1)!.pos));
	for (const pos of REAL_POSITIONS) {
		assert.isTrue(seen.has(pos), pos);
	}
});

test("rating a player equals developing him zero seasons", async () => {
	for (const [i, p] of players.entries()) {
		const viaPro = structuredClone(p);
		const viaCollege = structuredClone(p);
		await withSeededRandom(i, () => develop(viaPro, 0));
		await withSeededRandom(i, () => rateSync(viaCollege, Math.random));
		assert.deepStrictEqual(viaCollege, viaPro);
	}
});

test("a season of college development equals a season of pro development", async () => {
	for (const [i, p] of players.entries()) {
		for (const level of LEVELS) {
			const viaPro = nextSeason(p);
			const viaCollege = nextSeason(p);
			await withSeededRandom(i, () => develop(viaPro, 1, false, level));
			await withSeededRandom(i, () =>
				developSync(viaCollege, level, Math.random),
			);
			assert.deepStrictEqual(viaCollege, viaPro);
		}
	}
});

test("a better staff develops players further, on average", () => {
	const developedWith = (level: number) =>
		withSeededStream(FIXTURE_SEED, (rng) =>
			players.map((p) => {
				const copy = nextSeason(p);
				developSync(copy, level, rng);
				return copy.ratings.at(-1)!.ovr;
			}),
		);
	const mean = (values: number[]) =>
		values.reduce((sum, value) => sum + value, 0) / values.length;
	assert.isAbove(
		mean(developedWith(LEVELS[2]!)),
		mean(developedWith(LEVELS[0]!)),
	);
});

test("a real player or a locked ratings row is refused", () => {
	const real = { ...nextSeason(players[0]!), srID: "someone" };
	assert.throws(
		() => developSync(real, DEFAULT_LEVEL, Math.random),
		/real player/i,
	);

	const locked = nextSeason(players[1]!);
	locked.ratings.at(-1)!.locked = true;
	assert.throws(
		() => developSync(locked, DEFAULT_LEVEL, Math.random),
		/locked/i,
	);
});
