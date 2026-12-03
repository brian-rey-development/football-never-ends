import { assert, beforeAll, describe, test } from "vitest";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import { PLAYER } from "../../../common/constants.ts";
import { RATINGS, DEFAULT_LEVEL, ovr as ovrFunction } from "@fne/football";
import { SCOUTING_CONSTANTS } from "@fne/football/scouting";
import { estimateRatings } from "../scouting/estimate/liveEstimator.ts";
import type { Player } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import develop from "./develop.ts";
import { format } from "./format/index.ts";
import generate from "./generate.ts";
import { countRange, probWithin } from "../../../test/binomialBound.ts";
import { getZ } from "../../../test/getZ.ts";

const SEASON = 2016;
const NUM_PLAYERS = 60;
const SEED = 12345;
const GROWTH = 6;
const YEARS_IN_LEAGUE = 2;
const COVARIANCE_SAMPLES = 4000;
const COVARIANCE_TOLERANCE = 0.06;
const EXACT_DELTA_LIMIT = 1;

const withGrowth = (p: Player): Player => {
	const prev = last(p.ratings);
	const next = { ...prev, season: SEASON } as Record<string, unknown>;
	for (const key of RATINGS) {
		const value = (prev as unknown as Record<string, number>)[key];
		if (typeof value === "number" && key !== "hgt") {
			next[key] = Math.min(100, value + GROWTH);
		}
	}
	const row = next as unknown as Player["ratings"][number];
	row.ovr = ovrFunction(row, row.pos);
	return {
		...p,
		ratings: [{ ...prev, season: SEASON - 1 }, row] as Player["ratings"],
	};
};

const makePlayers = () => {
	const players: Player[] = [];
	for (let pid = 0; pid < NUM_PLAYERS; pid++) {
		const p = generate(PLAYER.FREE_AGENT, 23, SEASON - YEARS_IN_LEAGUE, false);
		develop(p, 0);
		players.push(withGrowth({ ...p, pid }));
	}
	return players;
};

// The change between two rows has the error of one season's estimate minus the other's. The seasons share a part RHO of their error, with covariance RHO squared times the smaller variance, which makes the difference smaller than two independent errors, and the delta can only be exact if that difference is within rounding of zero. Both ovr errors are taken to follow the sd of the rows' estimates.
const getChanceDeltaExact = (p: Player) => {
	const sd = (row: Player["ratings"][number]) =>
		estimateRatings(p, row, g.get("userTid"), DEFAULT_LEVEL, {
			purpose: "display",
		}).ovrSd!;
	const [first, latest] = [sd(p.ratings[0]), sd(last(p.ratings))];
	const variance =
		first ** 2 +
		latest ** 2 -
		2 * SCOUTING_CONSTANTS.RHO ** 2 * Math.min(first, latest) ** 2;
	return probWithin(EXACT_DELTA_LIMIT, Math.sqrt(Math.max(0, variance)));
};

const delta = async (p: Player) => {
	const out = await format(p, {
		ratings: ["ovr", "dovr"],
		season: SEASON,
		fuzz: true,
	});
	return out!.ratings.dovr;
};

const trueDelta = (p: Player) => last(p.ratings).ovr - p.ratings[0].ovr;

beforeAll(() => {
	resetG();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("lid", 1);
	setScoutingLevels({ [g.get("userTid")]: DEFAULT_LEVEL });
});

describe("estimated development", () => {
	test("the user's change in ovr is not the true change for outside players", async () => {
		const players = makePlayers();
		let exact = 0;
		const chances: number[] = [];
		for (const p of players) {
			if ((await delta(p)) === trueDelta(p)) {
				exact += 1;
			}
			chances.push(getChanceDeltaExact(p));
		}
		assert.isAtMost(exact, countRange(chances).high);
	});

	test("but it is the true change in god mode", async () => {
		g.setWithoutSavingToDB("godMode", true);
		try {
			for (const p of makePlayers()) {
				assert.strictEqual(await delta(p), trueDelta(p));
			}
		} finally {
			g.setWithoutSavingToDB("godMode", false);
		}
	});

	test("the error is shared between seasons but not identical", () => {
		const p = {
			...generate(PLAYER.FREE_AGENT, 23, SEASON - 2, false),
			pid: 1,
		};
		const draws = Array.from({ length: COVARIANCE_SAMPLES }, (_, i) => {
			const q = { ...p, pid: i };
			return [
				getZ(q, 0, "tha", SEASON - 1, SEED),
				getZ(q, 0, "tha", SEASON, SEED),
			] as const;
		});
		const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
		const a = draws.map(([x]) => x);
		const b = draws.map(([, y]) => y);
		const cov = mean(draws.map(([x, y]) => x * y)) - mean(a) * mean(b);
		assert.closeTo(cov, SCOUTING_CONSTANTS.RHO ** 2, COVARIANCE_TOLERANCE);
		assert.isTrue(draws.some(([x, y]) => x !== y));
	});

	test("a past row is read with what the team knew that season", () => {
		const [p] = makePlayers();
		const userTid = g.get("userTid");
		const row = p!.ratings[0]!;
		const asOutsider = { ...p!, tid: 5, stats: [] };
		const asFormerPlayer = {
			...asOutsider,
			stats: [{ season: row.season, tid: userTid }] as Player["stats"],
		};
		const outsider = estimateRatings(asOutsider, row, userTid, DEFAULT_LEVEL, {
			purpose: "display",
		});
		const former = estimateRatings(
			asFormerPlayer,
			row,
			userTid,
			DEFAULT_LEVEL,
			{ purpose: "display" },
		);
		assert.isBelow(former.sds.tha!, outsider.sds.tha!);
	});
});
