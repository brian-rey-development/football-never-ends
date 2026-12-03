import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import { assert, beforeAll, describe, test } from "vitest";
import { getTeamEstimate } from "../scouting/estimate/levels.ts";
import { last } from "@fne/kernel";
import { DEFAULT_LEVEL, MAX_LEVEL } from "@fne/football";
import {
	mockIDBLeague,
	resetCache,
	resetG,
	seedMathRandom,
} from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import develop from "../player/develop.ts";
import { loadTeamPerception } from "../player/teamPerception.ts";
import { countRange, probWithin } from "../../../test/binomialBound.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import {
	getRiskDiscount,
	MAX_RISK_DISCOUNT,
} from "../team/valueChange/riskAversion.ts";
import { EXPONENT } from "../team/valueChange/tradeValue.ts";
import type { Player } from "../../../common/types/player.ts";
import { SAMPLING_TIMEOUT_MS } from "../../../test/timeouts.ts";
import { mean } from "../../../test/harness/stats.ts";
import playerGenerate from "../player/generate.ts";
import updateValues from "../player/updateValues.ts";
import teamGenerate from "../team/generate.ts";

const SEED = 31337;
const NUM_TEAMS = 32;

// The slowest of these takes a few seconds on a loaded machine, so the default of 5 seconds is too close
const PLAYERS_PER_TEAM = 25;
const SHARP_TID = 5;
const BLIND_TID = 6;
const BLIND_LEVEL = 1;
const OWNER_TID = 10;
const PARTNER_TID = 11;
const UNCAPPED_AVERSION = 1000;
// A discount of d in z units lowers a trade value z ** EXPONENT, for z over 1, by the share 1 - (1 - d / z) ** EXPONENT, which is largest at z = 1 and, since d is capped, never above this. Below 1 trade value is z itself and the share is at most d.
const MAX_RELATIVE_DISCOUNT = Math.max(
	MAX_RISK_DISCOUNT,
	1 - (1 - MAX_RISK_DISCOUNT) ** EXPONENT,
);

// Two estimates read as the same whole number only if their raw difference is under this
const SAME_ESTIMATE_LIMIT = 1;

const calculator = new ValueChangeCalculator();

const getTradeValue = (tid: number, pid: number) =>
	calculator.evaluate({
		tid,
		pidsAdd: [pid],
		pidsRemove: [],
		dpidsAdd: [],
		dpidsRemove: [],
		tradingPartnerTid: PARTNER_TID,
	});

const setGodMode = (godMode: boolean) => {
	g.setWithoutSavingToDB("godMode", godMode);
};

// What an omniscient team would think the trade is worth
const getTrueTradeValue = async (tid: number, pid: number) => {
	setGodMode(true);
	try {
		return await getTradeValue(tid, pid);
	} finally {
		setGodMode(false);
	}
};

// Two views of one player at different precision differ by a normal error with the difference of their variances, because the less precise one is the more precise one plus noise. Both read as a whole number, so they can only agree when that error is small.
const getChanceSameOvr = (p: Player) => {
	const row = last(p.ratings);
	const sharp = getTeamEstimate(SHARP_TID, p, row, { ovrs: false }).ovrSd!;
	const blind = getTeamEstimate(BLIND_TID, p, row, { ovrs: false }).ovrSd!;
	return probWithin(
		SAME_ESTIMATE_LIMIT,
		Math.sqrt(Math.max(0, blind ** 2 - sharp ** 2)),
	);
};

// Enough players that comparing average errors is not at the mercy of a few random draws
const getOutsiders = async () => {
	const players: Player[] = [];
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		if (tid !== SHARP_TID && tid !== BLIND_TID) {
			players.push(...(await getPlayers(tid)));
		}
	}
	return players;
};

const getPlayers = (tid: number) =>
	idb.cache.players.indexGetAll("playersByTid", tid);

beforeAll(async () => {
	resetG();
	const restore = seedMathRandom(SEED);
	const season = g.get("season");
	const players: Player[] = [];
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		for (let i = 0; i < PLAYERS_PER_TEAM; i++) {
			const p = playerGenerate(tid, 22 + i, season - 2, true);
			develop(p, 0);
			players.push({ ...p, pid: tid * PLAYERS_PER_TEAM + i });
		}
	}

	restore();
	await resetCache({
		players,
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
	idb.league = mockIDBLeague();
	local.playerOvrMean = 48;
	local.playerOvrStd = 11;
	local.playerOvrMeanStdStale = false;
	for (const p of await idb.cache.players.getAll()) {
		await updateValues(p);
		await idb.cache.players.put(p);
	}

	const levels: Record<number, number> = {};
	for (let tid = 0; tid < NUM_TEAMS; tid++) {
		levels[tid] = DEFAULT_LEVEL;
	}
	levels[SHARP_TID] = MAX_LEVEL;
	levels[BLIND_TID] = BLIND_LEVEL;
	setScoutingLevels(levels);
});

describe("trade valuation", () => {
	test("two AI teams with different scouting value the same player differently", async () => {
		const players = await getOutsiders();
		let differing = 0;
		const chances: number[] = [];
		for (const p of players) {
			const sharp = await getTradeValue(SHARP_TID, p.pid);
			const blind = await getTradeValue(BLIND_TID, p.pid);
			if (Math.abs(sharp - blind) > 1e-9) {
				differing += 1;
			}
			chances.push(1 - getChanceSameOvr(p));
		}
		assert.isAtLeast(differing, countRange(chances).low);
	});

	test("a bigger scouting budget leaves a team more sure about incoming players", async () => {
		const players = await getOutsiders();
		for (const p of players) {
			const row = last(p.ratings);
			assert.isBelow(
				getTeamEstimate(SHARP_TID, p, row, { ovrs: false }).sds.tha!,
				getTeamEstimate(BLIND_TID, p, row, { ovrs: false }).sds.tha!,
			);
		}
	});

	test("a team values its own player closer to the truth than a rival does", async () => {
		const perceive = await loadTeamPerception([OWNER_TID, PARTNER_TID], {
			ovrs: false,
		});
		const players = await getPlayers(OWNER_TID);
		const ownError = mean(
			players.map((p) => Math.abs(perceive(OWNER_TID, p).value - p.value)),
		);
		const rivalError = mean(
			players.map((p) => Math.abs(perceive(PARTNER_TID, p).value - p.value)),
		);
		assert.isBelow(ownError, rivalError);
	});

	test("a player who joins a team is re-valued with the team's closer knowledge of him", async () => {
		const players = await getOutsiders();
		const perceive = await loadTeamPerception([PARTNER_TID], { ovrs: false });
		const chances = players.map((p) => {
			const row = last(p.ratings);
			const sdOutside = getTeamEstimate(PARTNER_TID, p, row, { ovrs: false });
			const sdOwn = getTeamEstimate(
				PARTNER_TID,
				{ ...p, tid: PARTNER_TID },
				row,
				{
					ovrs: false,
				},
			);
			const gap = Math.sqrt(
				Math.max(0, sdOutside.ovrSd! ** 2 - sdOwn.ovrSd! ** 2),
			);
			return 1 - probWithin(SAME_ESTIMATE_LIMIT, gap);
		});
		const changed = players.filter(
			(p) =>
				perceive(PARTNER_TID, p).value !==
				perceive(PARTNER_TID, { ...p, tid: PARTNER_TID }).value,
		);
		assert.isAtLeast(changed.length, countRange(chances).low);
	});

	test("god mode makes every team value players at their true value", async () => {
		const [p] = await getPlayers(OWNER_TID);
		const truth = await getTrueTradeValue(SHARP_TID, p!.pid);
		setGodMode(true);
		try {
			assert.strictEqual(await getTradeValue(BLIND_TID, p!.pid), truth);
		} finally {
			setGodMode(false);
		}
	});
});

describe("risk aversion", () => {
	const calculators = new Map<number, ValueChangeCalculator>();
	const calculatorFor = (riskAversion: number) => {
		const known = calculators.get(riskAversion);
		if (known) {
			return known;
		}
		const made = new ValueChangeCalculator({ riskAversion });
		calculators.set(riskAversion, made);
		return made;
	};

	const evaluateWith = (riskAversion: number, tid: number, pid: number) =>
		calculatorFor(riskAversion).evaluate({
			tid,
			pidsAdd: [pid],
			pidsRemove: [],
			dpidsAdd: [],
			dpidsRemove: [],
			tradingPartnerTid: PARTNER_TID,
		});

	test("the discount is zero without uncertainty, grows with it and is capped", () => {
		assert.strictEqual(getRiskDiscount(0), 0);
		assert.isBelow(getRiskDiscount(2), getRiskDiscount(4));
		assert.strictEqual(getRiskDiscount(1000), MAX_RISK_DISCOUNT);
	});

	test("a team that is unsure about an incoming player values him a little less", async () => {
		const players = await getOutsiders();
		const sample = players.slice(0, 100);
		let lower = 0;
		for (const p of sample) {
			const cautious = await evaluateWith(0.25, BLIND_TID, p.pid);
			const neutral = await evaluateWith(0, BLIND_TID, p.pid);
			assert.isAtMost(cautious, neutral + 1e-9);
			if (cautious < neutral - 1e-9) {
				lower += 1;
			}
		}
		// The discount is positive whenever there is any uncertainty, so every one of them is lower
		assert.strictEqual(lower, sample.length);
	});

	test(
		"the discount stays small next to the value of the player, and the cap bounds it",
		async () => {
			const players = await getOutsiders();
			for (const p of players.slice(0, 400)) {
				const neutral = await evaluateWith(0, BLIND_TID, p.pid);
				const typical = await evaluateWith(0.25, BLIND_TID, p.pid);
				const capped = await evaluateWith(UNCAPPED_AVERSION, BLIND_TID, p.pid);
				const scale = Math.max(Math.abs(neutral), 1);
				assert.isAtMost(
					Math.abs(neutral - typical) / scale,
					MAX_RELATIVE_DISCOUNT + 1e-9,
				);
				assert.isAtMost(
					Math.abs(neutral - capped) / scale,
					MAX_RELATIVE_DISCOUNT + 1e-9,
				);
				assert.isAtMost(capped, typical + 1e-9);
				assert.isAtMost(typical, neutral + 1e-9);
			}
		},
		SAMPLING_TIMEOUT_MS,
	);

	test("there is no discount when nothing is uncertain", async () => {
		const [p] = await getPlayers(OWNER_TID);
		setGodMode(true);
		try {
			assert.strictEqual(
				await evaluateWith(0.25, BLIND_TID, p!.pid),
				await evaluateWith(0, BLIND_TID, p!.pid),
			);
		} finally {
			setGodMode(false);
		}
	});
});
