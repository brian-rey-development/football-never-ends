import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PLAYER } from "../../../common/constants.ts";
import { MAX_LEVEL } from "@fne/football";
import type { CollegeSeasonRow } from "@fne/college";
import type { Player, PlayerWithoutKey } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import {
	resetG,
	saveWorkerState,
	withSeededRandom,
} from "../../../test/helpers.ts";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import develop from "./develop.ts";
import generate from "./generate.ts";
import {
	createTeamPerception,
	getConsensusEstimate,
} from "./teamPerception.ts";
import {
	FADE_SEASONS,
	PRODUCTION_BOUND,
	productionTerm,
	SEASON_WEIGHTS,
	SURPRISE_SCALE,
} from "./productionTerm.ts";

const DRAFT_YEAR = 2030;
const HUGE = 1000;

const rowOf = (season: number, surprise?: number): CollegeSeasonRow => ({
	season,
	ctid: 0,
	gp: 12,
	gs: 12,
	stats: {},
	age: 21,
	sos: 0,
	share: 0.5,
	adjusted: 100,
	injuries: [],
	...(surprise === undefined ? {} : { surprise }),
});

const playerWith = (
	surprises: (number | undefined)[],
	draftYear = DRAFT_YEAR,
) => {
	const seasons = surprises.map((s, i) =>
		rowOf(draftYear - surprises.length + 1 + i, s),
	);
	return {
		draft: { year: draftYear },
		collegeCareer: { seasons },
	} as unknown as PlayerWithoutKey;
};

const bounded = (surprise: number) =>
	PRODUCTION_BOUND * Math.tanh(surprise / SURPRISE_SCALE);

describe("productionTerm", () => {
	test("a player without a college career has no term", () => {
		const p = { draft: { year: DRAFT_YEAR } } as unknown as PlayerWithoutKey;
		assert.strictEqual(productionTerm(p, DRAFT_YEAR), 0);
	});

	test("rows written before surprise existed give no term", () => {
		assert.strictEqual(
			productionTerm(playerWith([undefined, undefined]), DRAFT_YEAR),
			0,
		);
		assert.strictEqual(productionTerm(playerWith([]), DRAFT_YEAR), 0);
	});

	test("a huge surprise is held to the bound, with the sign of the surprise", () => {
		assert.closeTo(productionTerm(playerWith([HUGE]), DRAFT_YEAR), 3, 1e-9);
		assert.closeTo(productionTerm(playerWith([-HUGE]), DRAFT_YEAR), -3, 1e-9);
		assert.isAtMost(PRODUCTION_BOUND, 3);
	});

	test("a surprise of 0 gives 0, and a single season takes full weight", () => {
		assert.strictEqual(productionTerm(playerWith([0]), DRAFT_YEAR), 0);
		assert.closeTo(
			productionTerm(playerWith([1.2]), DRAFT_YEAR),
			bounded(1.2),
			1e-9,
		);
	});

	test("the last season weighs more than the one before it", () => {
		const { last, previous } = SEASON_WEIGHTS;
		assert.isAbove(last, previous);
		assert.closeTo(
			productionTerm(playerWith([2, -1]), DRAFT_YEAR),
			bounded(previous * 2 + last * -1),
			1e-9,
		);
		assert.isAbove(
			productionTerm(playerWith([-1, 2]), DRAFT_YEAR),
			productionTerm(playerWith([2, -1]), DRAFT_YEAR),
		);
	});

	test("only his last two college seasons count", () => {
		assert.strictEqual(
			productionTerm(playerWith([HUGE, 1, 0.5]), DRAFT_YEAR),
			productionTerm(playerWith([1, 0.5]), DRAFT_YEAR),
		);
	});

	test("a last season that has a surprise is paired with the one before it that has one", () => {
		assert.strictEqual(
			productionTerm(playerWith([1, undefined, 0.5]), DRAFT_YEAR),
			productionTerm(playerWith([1, 0.5]), DRAFT_YEAR),
		);
	});

	test("the term is at full strength in college and in his draft year", () => {
		const p = playerWith([1.5, 1.5], DRAFT_YEAR);
		const full = productionTerm(p, DRAFT_YEAR);
		assert.isAbove(full, 0);
		assert.strictEqual(productionTerm(p, DRAFT_YEAR - 2), full);
	});

	test("the term fades linearly to 0 over the pro seasons after his draft", () => {
		const p = playerWith([1.5, 1.5], DRAFT_YEAR);
		const full = productionTerm(p, DRAFT_YEAR);
		for (let years = 1; years < FADE_SEASONS; years++) {
			assert.closeTo(
				productionTerm(p, DRAFT_YEAR + years),
				full * (1 - years / FADE_SEASONS),
				1e-9,
			);
		}
		assert.strictEqual(productionTerm(p, DRAFT_YEAR + FADE_SEASONS), 0);
		assert.strictEqual(productionTerm(p, DRAFT_YEAR + FADE_SEASONS + 4), 0);
	});

	test("the fade keeps the sign of a negative term", () => {
		const p = playerWith([-1.5, -1.5], DRAFT_YEAR);
		assert.isBelow(productionTerm(p, DRAFT_YEAR + 1), 0);
		assert.isAbove(
			productionTerm(p, DRAFT_YEAR + 1),
			productionTerm(p, DRAFT_YEAR),
		);
	});
});

describe("the production term in the market view", () => {
	const SEASON = 2030;
	const SEED = 4242;
	const NUM_PLAYERS = 30;
	const OVR_MEAN = 48;
	const OVR_STD = 11;
	const TEAM = 3;
	const LARGE_SURPRISE = 4;
	const BOTTOM = 0;
	const TOP = 100;

	let restoreState: () => void;
	let players: Player[];

	const college = (surprise: number): Pick<Player, "collegeCareer"> => ({
		collegeCareer: {
			ctid: 0,
			intakeSeason: SEASON - 3,
			seasonsPlayed: 3,
			redshirted: false,
			stars: 3,
			transfers: [],
			seasons: [rowOf(SEASON - 1, surprise), rowOf(SEASON, surprise)],
			awards: [],
		},
	});

	const withSurprise = (p: Player, surprise: number): Player => ({
		...p,
		...college(surprise),
		draft: { ...p.draft, year: SEASON },
	});

	beforeAll(async () => {
		restoreState = saveWorkerState();
		resetG();
		g.setWithoutSavingToDB("season", SEASON);
		g.setWithoutSavingToDB("lid", 1);
		local.playerOvrMean = OVR_MEAN;
		local.playerOvrStd = OVR_STD;
		setScoutingLevels({ [g.get("userTid")]: MAX_LEVEL, [TEAM]: MAX_LEVEL });
		players = await withSeededRandom(SEED, () => {
			const made: Player[] = [];
			for (let pid = 0; pid < NUM_PLAYERS; pid++) {
				const p = generate(PLAYER.UNDRAFTED, 21, SEASON, false);
				develop(p, 0);
				made.push({ ...p, pid });
			}
			return made;
		});
	});

	afterAll(() => {
		restoreState();
	});

	test("a high surprise raises the public ovr and pot by at most the bound", () => {
		for (const p of players) {
			const plain = getConsensusEstimate(p);
			const raised = getConsensusEstimate(withSurprise(p, LARGE_SURPRISE));
			assert.isAtLeast(raised.ovr, plain.ovr);
			assert.isAtMost(raised.ovr - plain.ovr, PRODUCTION_BOUND + 1e-9);
			assert.isAtMost(raised.pot - plain.pot, PRODUCTION_BOUND + 1e-9);
		}
		const gains = players.map(
			(p) =>
				getConsensusEstimate(withSurprise(p, LARGE_SURPRISE)).ovr -
				getConsensusEstimate(p).ovr,
		);
		assert.isTrue(gains.some((gain) => gain > PRODUCTION_BOUND / 2));
	});

	test("a low surprise lowers it, and pot never falls under ovr", () => {
		for (const p of players) {
			const plain = getConsensusEstimate(p);
			const lowered = getConsensusEstimate(withSurprise(p, -LARGE_SURPRISE));
			assert.isAtMost(lowered.ovr, plain.ovr);
			assert.isAtLeast(lowered.pot, lowered.ovr);
			assert.isAtLeast(lowered.ovr, BOTTOM);
			assert.isAtMost(lowered.pot, TOP);
		}
	});

	test("the estimate it was built from is not changed", () => {
		const [p] = players;
		const before = structuredClone(getConsensusEstimate(p!));
		getConsensusEstimate(withSurprise(p!, LARGE_SURPRISE), { intervals: true });
		assert.deepStrictEqual(getConsensusEstimate(p!), before);
	});

	test("the term has faded away three pro seasons after his draft", () => {
		const [p] = players;
		g.setWithoutSavingToDB("season", SEASON + FADE_SEASONS);
		try {
			assert.deepStrictEqual(
				getConsensusEstimate(withSurprise(p!, LARGE_SURPRISE)),
				getConsensusEstimate(p!),
			);
		} finally {
			g.setWithoutSavingToDB("season", SEASON);
		}
	});

	test("the exact path used when fuzz is disabled stays exact", () => {
		g.setWithoutSavingToDB("godMode", true);
		try {
			for (const p of players) {
				const estimate = getConsensusEstimate(withSurprise(p, LARGE_SURPRISE));
				assert.strictEqual(estimate.ovr, last(p.ratings).ovr);
				assert.strictEqual(estimate.pot, last(p.ratings).pot);
			}
		} finally {
			g.setWithoutSavingToDB("godMode", false);
		}
	});

	test("a team's own perception does not read it", () => {
		const perceive = createTeamPerception(OVR_MEAN, OVR_STD);
		for (const p of players) {
			const alone = perceive(TEAM, p);
			const praised = createTeamPerception(OVR_MEAN, OVR_STD)(
				TEAM,
				withSurprise(p, LARGE_SURPRISE),
			);
			assert.deepStrictEqual(praised, alone);
		}
	});
});
