import { afterEach, assert, beforeAll, describe, test, vi } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import names from "../../../../../data/names.json";
import femaleNames from "../../../../../data/names-female.json";
import { resetG } from "../../../../test/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import {
	ARCHETYPES,
	generateExecutives,
	generateReplacements,
	type GenerateInput,
} from "./generate.ts";
import {
	BACKGROUNDS,
	MAX_BACKGROUND_OWNERS,
} from "../../../../common/executiveBackgrounds.ts";
import { executiveNameKey, isRealExecutiveName } from "../text/names.ts";
import { MAX_TIC_OWNERS } from "../text/voice.ts";

const SEED = 20260101;
const SEASON = 2026;
const FIRST_EID = 1;
const TEAM_COUNT = 32;
const CENTER_TOLERANCE = 0.03;
const MIN_AGE = 38;
const MAX_AGE = 68;
const YOUNG_HIRE_MAX_AGE = 50;

const SHARE_SEEDS = 10;

let bio: PlayerBioInfoProcessed;
let realBio: PlayerBioInfoProcessed;
let realFemaleBio: PlayerBioInfoProcessed;

type NameWeights = Record<string, number>;

const toCumSum = (weights: NameWeights): [string, number][] => {
	let total = 0;
	return Object.entries(weights).map(([name, weight]) => {
		total += weight;
		return [name, total];
	});
};

// The test environment's loadNames() returns a single dummy name, so the
// uniqueness cases need the shipped name data to have a real pool to draw from.
const loadRealBio = (): PlayerBioInfoProcessed => {
	const usa = names.countries.USA;
	return {
		...bio,
		countries: {
			USA: { first: toCumSum(usa.first), last: toCumSum(usa.last) },
		},
		frequencies: [["USA", 1]],
	};
};

const loadRealFemaleBio = (): PlayerBioInfoProcessed => ({
	...bio,
	countries: {
		USA: {
			first: toCumSum(femaleNames.countries.USA),
			last: toCumSum(names.countries.USA.last),
		},
	},
	frequencies: [["USA", 1]],
});

const poolBio = (
	first: NameWeights,
	last: NameWeights,
): PlayerBioInfoProcessed => ({
	...bio,
	countries: { USA: { first: toCumSum(first), last: toCumSum(last) } },
	frequencies: [["USA", 1]],
});

const EMPTY_FEMALE_BIO: PlayerBioInfoProcessed = {
	countries: {},
	default: { colleges: [], fractionSkipCollege: 0, races: [] },
	frequencies: [],
};

const femaleShare = (leagueGender: "female" | "male") => {
	let female = 0;
	let total = 0;
	for (let i = 0; i < SHARE_SEEDS; i++) {
		const gms = generateExecutives(
			makeInput({ seed: SEED + i, userTids: [], leagueGender }),
		);
		total += gms.length;
		female += gms.filter((gm) => gm.gender === "female").length;
	}
	return female / total;
};

beforeAll(async () => {
	resetG();
	bio = await loadNames();
	realBio = loadRealBio();
	realFemaleBio = loadRealFemaleBio();
});

afterEach(() => {
	vi.restoreAllMocks();
});

const makeTeams = (count: number) =>
	Array.from({ length: count }, (_, tid) => ({ tid }));

const makeInput = (overrides: Partial<GenerateInput> = {}): GenerateInput => ({
	seed: SEED,
	season: SEASON,
	phase: PHASE.DRAFT,
	teams: makeTeams(TEAM_COUNT),
	userTids: [5],
	spectator: false,
	bios: { female: bio, male: bio },
	leagueGender: "male",
	firstEid: FIRST_EID,
	...overrides,
});

describe("generateExecutives", () => {
	test("one GM per active AI team", () => {
		const gms = generateExecutives(makeInput());
		assert.strictEqual(gms.length, 31);
		assert.isFalse(gms.some((gm) => gm.tenures[0]!.tid === 5));
		assert.deepStrictEqual(
			gms.map((gm) => gm.eid),
			Array.from({ length: 31 }, (_, i) => FIRST_EID + i),
		);
	});

	test("fills the executive fields from the contract", () => {
		for (const gm of generateExecutives(makeInput())) {
			assert.strictEqual(gm.role, "gm");
			assert.strictEqual(gm.tenures.length, 1);
			assert.deepStrictEqual(gm.tenures[0]!.start, {
				season: SEASON,
				phase: PHASE.DRAFT,
			});
			assert.isUndefined(gm.tenures[0]!.end);
			const age = SEASON - gm.born.year;
			assert.isAtLeast(age, MIN_AGE);
			assert.isAtMost(age, MAX_AGE);
			assert.deepStrictEqual(gm.memories, []);
			assert.deepStrictEqual(gm.quotes, []);
		}
	});

	test("no tic belongs to more than three GMs in a league", () => {
		const owners = new Map<string, number>();
		for (const gm of generateExecutives(makeInput())) {
			for (const tic of gm.voice.tics) {
				owners.set(tic, (owners.get(tic) ?? 0) + 1);
			}
		}
		assert.isAtMost(Math.max(...owners.values()), MAX_TIC_OWNERS);
	});

	test("cycles the five archetypes in a balanced mix", () => {
		const counts = new Map<string, number>();
		for (const gm of generateExecutives(makeInput({ userTids: [] }))) {
			counts.set(gm.archetype, (counts.get(gm.archetype) ?? 0) + 1);
		}
		assert.strictEqual(counts.size, 5);
		for (const count of counts.values()) {
			assert.isAtLeast(count, 6);
			assert.isAtMost(count, 7);
		}
	});

	test("a 32 team league repeats a background at most twice", () => {
		for (let i = 0; i < SHARE_SEEDS; i++) {
			const gms = generateExecutives(
				makeInput({ seed: SEED + i, userTids: [], teams: makeTeams(32) }),
			);
			const counts = new Map<string, number>();
			for (const gm of gms) {
				counts.set(gm.background, (counts.get(gm.background) ?? 0) + 1);
			}
			assert.strictEqual(gms.length, 32);
			assert.isAtMost(Math.max(...counts.values()), MAX_BACKGROUND_OWNERS);
		}
	});

	test("the background pool covers a full league at two each", () => {
		assert.isAtLeast(BACKGROUNDS.length * MAX_BACKGROUND_OWNERS, 32);
	});

	test("a league larger than the pool still gets a background each", () => {
		const gms = generateExecutives(
			makeInput({ userTids: [], teams: makeTeams(60) }),
		);
		assert.strictEqual(gms.length, 60);
		for (const gm of gms) {
			assert.include(BACKGROUNDS, gm.background);
		}
	});

	test("replacements do not push a background past two", () => {
		const league = generateExecutives(
			makeInput({ userTids: [], teams: makeTeams(32) }),
		);
		const hires = generateReplacements({
			...makeInput(),
			tids: [0, 1, 2, 3],
			firstEid: 100,
			existing: league.slice(4),
		});
		const counts = new Map<string, number>();
		for (const gm of [...league.slice(4), ...hires]) {
			counts.set(gm.background, (counts.get(gm.background) ?? 0) + 1);
		}
		assert.isAtMost(Math.max(...counts.values()), MAX_BACKGROUND_OWNERS);
	});

	test("a replacement hire can be held under an age", () => {
		const hires = (maxAge?: number) =>
			generateReplacements({
				...makeInput({ ...(maxAge === undefined ? {} : { maxAge }) }),
				tids: Array.from({ length: TEAM_COUNT }, (_, tid) => tid),
				firstEid: 100,
				existing: [],
			}).map((gm) => SEASON - gm.born.year);
		assert.isAbove(Math.max(...hires()), YOUNG_HIRE_MAX_AGE);
		assert.isAtMost(Math.max(...hires(YOUNG_HIRE_MAX_AGE)), YOUNG_HIRE_MAX_AGE);
	});

	test("odd league shapes", () => {
		const count = (input: Partial<GenerateInput>) =>
			generateExecutives(makeInput(input)).length;
		assert.strictEqual(count({ teams: makeTeams(2), userTids: [0] }), 1);
		assert.strictEqual(count({ teams: makeTeams(40), userTids: [0] }), 39);
		const withDisabled = [{ tid: 0 }, { tid: 3, disabled: true }, { tid: 9 }];
		assert.strictEqual(count({ teams: withDisabled, userTids: [0] }), 1);
		assert.strictEqual(count({ teams: withDisabled, userTids: [0, 9] }), 0);
		assert.strictEqual(count({ spectator: true, userTids: [0] }), 32);
	});

	test("deterministic and Math.random free", () => {
		const spy = vi.spyOn(Math, "random");
		const first = generateExecutives(makeInput());
		const second = generateExecutives(makeInput());
		assert.deepStrictEqual(first, second);
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("different seeds give different leagues", () => {
		const namesOf = (seed: number) =>
			generateExecutives(
				makeInput({ seed, bios: { female: realFemaleBio, male: realBio } }),
			)
				.map((gm) => executiveNameKey(gm.firstName, gm.lastName))
				.join("|");
		assert.notStrictEqual(namesOf(SEED), namesOf(SEED + 1));
	});

	test("names are unique and never real", () => {
		const gms = generateExecutives(
			makeInput({ bios: { female: realFemaleBio, male: realBio } }),
		);
		const keys = new Set(
			gms.map((gm) => executiveNameKey(gm.firstName, gm.lastName)),
		);
		assert.strictEqual(keys.size, 31);
		for (const gm of gms) {
			assert.isFalse(isRealExecutiveName(gm.firstName, gm.lastName));
		}
	});

	test("league trait means are centered", () => {
		const gms = generateExecutives(makeInput({ userTids: [] }));
		const keys = [
			"winNow",
			"pickValue",
			"riskTolerance",
			"capDiscipline",
			"activity",
			"endowment",
			"candor",
		] as const;
		for (const key of keys) {
			const mean =
				gms.reduce((sum, gm) => sum + gm.traits[key], 0) / gms.length;
			assert.approximately(mean, 0.5, CENTER_TOLERANCE, key);
		}
	});

	test("gives every executive a gender", () => {
		for (const gm of generateExecutives(makeInput())) {
			assert.include(["female", "male"], gm.gender);
		}
	});

	test("female share in a male league is rare but real", () => {
		const share = femaleShare("male");
		assert.isAtLeast(share, 0.05);
		assert.isAtMost(share, 0.16);
	});

	test("every GM of a female league is a woman", () => {
		assert.strictEqual(femaleShare("female"), 1);
	});

	test("first names come from the pool of the executive's gender", () => {
		const bios = {
			female: poolBio({ Zara: 1, Zoe: 1 }, { Moore: 1, Cole: 1 }),
			male: poolBio({ Pat: 1, Les: 1 }, { Moore: 1, Cole: 1 }),
		};
		// Only a male league mixes both, and women are rare there, so several seeds make sure some appear
		const gms = Array.from({ length: SHARE_SEEDS }, (_, i) =>
			generateExecutives(
				makeInput({ seed: SEED + i, userTids: [], leagueGender: "male", bios }),
			),
		).flat();
		const women = gms.filter((gm) => gm.gender === "female");
		const men = gms.filter((gm) => gm.gender === "male");
		assert.isAbove(women.length, 0);
		assert.isAbove(men.length, 0);
		for (const gm of women) {
			assert.include(["Zara", "Zoe"], gm.firstName);
			assert.include(["Moore", "Cole"], gm.lastName);
		}
		for (const gm of men) {
			assert.include(["Pat", "Les"], gm.firstName);
		}
	});

	test("a woman without a usable female pool takes a male name", () => {
		const input = makeInput({
			userTids: [],
			leagueGender: "female",
			bios: {
				female: EMPTY_FEMALE_BIO,
				male: poolBio({ Pat: 1 }, { Moore: 1 }),
			},
		});
		const women = generateExecutives(input).filter(
			(gm) => gm.gender === "female",
		);
		assert.isAbove(women.length, 0);
		for (const gm of women) {
			assert.strictEqual(gm.firstName, "Pat");
			assert.strictEqual(gm.lastName, "Moore");
		}
	});

	test("never draws a real name for either gender", () => {
		const input = makeInput({
			userTids: [],
			leagueGender: "female",
			bios: {
				female: poolBio({ Dawn: 1 }, { Aponte: 1, Cole: 2 }),
				male: poolBio({ Les: 1 }, { Snead: 1, Cole: 2 }),
			},
		});
		for (const gm of generateExecutives(input)) {
			assert.isFalse(isRealExecutiveName(gm.firstName, gm.lastName));
		}
	});

	test("one taken set covers both genders", () => {
		const gms = generateExecutives(
			makeInput({
				userTids: [],
				leagueGender: "female",
				bios: { female: realFemaleBio, male: realBio },
			}),
		);
		const keys = new Set(
			gms.map((gm) => executiveNameKey(gm.firstName, gm.lastName)),
		);
		assert.strictEqual(keys.size, gms.length);
	});

	test("gender and name are deterministic per seed", () => {
		const run = () =>
			generateExecutives(
				makeInput({
					leagueGender: "female",
					bios: { female: realFemaleBio, male: realBio },
				}),
			).map((gm) => [gm.gender, gm.firstName, gm.lastName]);
		assert.deepStrictEqual(run(), run());
	});

	test("a seeded league is pinned to its first GMs", () => {
		const gms = generateExecutives(
			makeInput({
				userTids: [],
				bios: { female: realFemaleBio, male: realBio },
			}),
		);
		const first = gms
			.slice(0, 6)
			.map((gm) => [gm.archetype, gm.firstName, gm.lastName, gm.gender]);
		assert.deepStrictEqual(first, GOLDEN_FIRST_SIX);
		assert.strictEqual(
			gms.map((gm) => gm.archetype[0]).join(""),
			GOLDEN_ARCHETYPE_INITIALS,
		);
	});

	test("the archetype list is pinned", () => {
		assert.deepStrictEqual(
			[...ARCHETYPES],
			[
				"gambler",
				"draftBuilder",
				"accountant",
				"traditionalist",
				"opportunist",
			],
		);
	});
});

const GOLDEN_FIRST_SIX = [
	["opportunist", "Scott", "Shackelford", "male"],
	["draftBuilder", "Randy", "Patterson", "male"],
	["gambler", "A'dia", "Walker", "female"],
	["traditionalist", "Kevin", "Hutchison", "male"],
	["gambler", "Cedric", "Storey", "male"],
	["gambler", "Brandon", "Taylor", "male"],
];

const GOLDEN_ARCHETYPE_INITIALS = "odgtggdatdtodttoogagtdoagaodagda";
