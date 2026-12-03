import { afterEach, assert, beforeAll, describe, test, vi } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { GmExecutive } from "../../../../common/executiveTypes.ts";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import names from "../../../../../data/names.json";
import { resetG } from "../../../../test/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	generateExecutives,
	generateReplacements,
	RECENTER_MIN_HIRES,
	type GenerateInput,
	type ReplacementInput,
} from "./generate.ts";
import { executiveNameKey } from "../text/names.ts";
import { executiveRng } from "../kernel/rng.ts";
import { drawTraits } from "../kernel/traits.ts";

const SEED = 20260101;
const SEASON = 2027;
const TEAM_COUNT = 32;
const NEW_TID = 40;
const OTHER_EID = 500;

let realBio: PlayerBioInfoProcessed;

const toCumSum = (weights: Record<string, number>): [string, number][] => {
	let total = 0;
	return Object.entries(weights).map(([name, weight]) => {
		total += weight;
		return [name, total];
	});
};

beforeAll(async () => {
	resetG();
	const base = await loadNames();
	const usa = names.countries.USA;
	realBio = {
		...base,
		countries: {
			USA: { first: toCumSum(usa.first), last: toCumSum(usa.last) },
		},
		frequencies: [["USA", 1]],
	};
});

afterEach(() => {
	vi.restoreAllMocks();
});

const league = (): GmExecutive[] =>
	generateExecutives({
		seed: SEED,
		season: SEASON,
		phase: PHASE.PRESEASON,
		teams: Array.from({ length: TEAM_COUNT }, (_, tid) => ({ tid })),
		userTids: [],
		spectator: false,
		bios: { female: realBio, male: realBio },
		leagueGender: "male",
		firstEid: 1,
	} satisfies GenerateInput);

const replacementInput = (
	overrides: Partial<ReplacementInput> = {},
): ReplacementInput => ({
	seed: SEED,
	season: SEASON,
	phase: PHASE.REGULAR_SEASON,
	tids: [NEW_TID],
	bios: { female: realBio, male: realBio },
	leagueGender: "male",
	firstEid: OTHER_EID,
	existing: league(),
	...overrides,
});

describe("generateReplacements", () => {
	test("starts the tenure at the given mark with no end", () => {
		const [gm] = generateReplacements(replacementInput());
		assert.deepStrictEqual(gm!.tenures, [
			{ tid: NEW_TID, start: { season: SEASON, phase: PHASE.REGULAR_SEASON } },
		]);
		assert.strictEqual(gm!.role, "gm");
		assert.strictEqual(gm!.eid, OTHER_EID);
	});

	test("age and gender depend on the eid and not on how many GMs came before", () => {
		const [alone] = generateReplacements(replacementInput({ existing: [] }));
		const [crowded] = generateReplacements(replacementInput());
		assert.strictEqual(alone!.born.year, crowded!.born.year);
		assert.strictEqual(alone!.gender, crowded!.gender);
	});

	test("hires the archetype the league has the fewest of", () => {
		const existing = league().filter((gm) => gm.archetype !== "accountant");
		const [gm] = generateReplacements(replacementInput({ existing }));
		assert.strictEqual(gm!.archetype, "accountant");
	});

	test("traits are an uncentered draw for the archetype", () => {
		const [gm] = generateReplacements(replacementInput());
		const expected = drawTraits(
			gm!.archetype,
			executiveRng(SEED, gm!.eid, "traits"),
		);
		assert.deepStrictEqual(gm!.traits, expected);
	});

	test("names differ from every existing executive, retired or not", () => {
		const existing = league().map((gm) => ({
			...gm,
			tenures: gm.tenures.map((t) => ({ ...t, end: t.start })),
		}));
		const hires = generateReplacements(
			replacementInput({ existing, tids: [40, 41, 42, 43, 44, 45] }),
		);
		const taken = new Set(
			existing.map((gm) => executiveNameKey(gm.firstName, gm.lastName)),
		);
		const keys = hires.map((gm) => executiveNameKey(gm.firstName, gm.lastName));
		assert.strictEqual(new Set(keys).size, hires.length);
		for (const key of keys) {
			assert.isFalse(taken.has(key));
		}
	});

	test("hires several teams with consecutive eids and spreads archetypes", () => {
		const hires = generateReplacements(
			replacementInput({ existing: [], tids: [1, 2, 3, 4, 5] }),
		);
		assert.deepStrictEqual(
			hires.map((gm) => gm.eid),
			[500, 501, 502, 503, 504],
		);
		assert.strictEqual(new Set(hires.map((gm) => gm.archetype)).size, 5);
	});

	test("is deterministic and never calls Math.random", () => {
		const spy = vi.spyOn(Math, "random");
		const first = generateReplacements(replacementInput());
		const second = generateReplacements(replacementInput());
		assert.deepStrictEqual(first, second);
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("starts the tenure with the event cursor when one is given", () => {
		const [gm] = generateReplacements(replacementInput({ eventEid: 812 }));
		assert.deepStrictEqual(gm!.tenures[0]!.start, {
			season: SEASON,
			phase: PHASE.REGULAR_SEASON,
			eventEid: 812,
		});
	});
});

describe("a large batch of hires", () => {
	const mean = (gms: readonly GmExecutive[]) =>
		gms.reduce((sum, gm) => sum + gm.traits.winNow, 0) / gms.length;

	const biasedLeague = () =>
		league()
			.slice(0, 8)
			.map((gm) => ({ ...gm, traits: { ...gm.traits, winNow: 0.6 } }));

	test("more than the threshold re-centers against the employed GMs", () => {
		const existing = biasedLeague();
		const hires = generateReplacements(
			replacementInput({
				existing,
				tids: Array.from({ length: RECENTER_MIN_HIRES + 4 }, (_, i) => 50 + i),
			}),
		);
		assert.approximately(mean([...existing, ...hires]), 0.5, 0.01);
	});

	test("at the threshold the draws are left uncentered", () => {
		const hires = generateReplacements(
			replacementInput({
				existing: biasedLeague(),
				tids: Array.from({ length: RECENTER_MIN_HIRES }, (_, i) => 50 + i),
			}),
		);
		for (const gm of hires) {
			const expected = drawTraits(
				gm.archetype,
				executiveRng(SEED, gm.eid, "traits"),
			);
			assert.deepStrictEqual(gm.traits, expected);
		}
	});
});
