import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PHASE } from "../../../common/constants.ts";
import type { Team } from "../../../common/types/team.ts";
import { seedMathRandom } from "../../../test/helpers.ts";
import { cleanup, createSimLeague } from "../../../test/smoke-helpers.ts";
import {
	LEAGUE_SETUP_TIMEOUT_MS,
	SIMULATION_TIMEOUT_MS,
} from "../../../test/timeouts.ts";
import connectMeta from "../../db/connectMeta.ts";
import { idb } from "../../db/idb.ts";
import { SafeIdb } from "../../db/SafeIdb.ts";
import g from "../../util/g.ts";
import betweenAiTeams from "./betweenAiTeams.ts";
import { firstsOwed, MAX_FUTURE_FIRSTS_OWED } from "./tradeIntent.ts";
import newPhase from "../phase/newPhase.ts";

const SEED = 20260;
const ATTEMPTS = 150;
const VETERAN_AGE = 27;
const FIRST_ROUND = 1;
const CLEAR_MARGIN = 1.5;
// One contender starts at the limit, so the rule is what keeps its last firsts at home
const INDEBTED_TID = 2;
const CREDITOR_TID = 3;

type Strategy = Team["strategy"];

type Flows = { picksSent: number; veteransReceived: number };

const strategyOf = (tid: number): Strategy =>
	tid % 2 === 0 ? "contending" : "rebuilding";

const splitLeague = async () => {
	for (const t of await idb.cache.teams.getAll()) {
		await idb.cache.teams.put({ ...t, strategy: strategyOf(t.tid) });
	}
};

const ownFirsts = async (tid: number) =>
	(await idb.cache.draftPicks.getAll()).filter(
		(dp) => dp.round === FIRST_ROUND && dp.originalTid === tid,
	);

const oweTheLimit = async () => {
	const firsts = (await ownFirsts(INDEBTED_TID)).slice(
		0,
		MAX_FUTURE_FIRSTS_OWED,
	);
	for (const dp of firsts) {
		await idb.cache.draftPicks.put({ ...dp, tid: CREDITOR_TID });
	}
};

const isVeteran = async (pid: number) => {
	const p = await idb.cache.players.get(pid);
	return p !== undefined && g.get("season") - p.born.year >= VETERAN_AGE;
};

const tradeFlows = async () => {
	const flows: Record<Strategy, Flows> = {
		contending: { picksSent: 0, veteransReceived: 0 },
		rebuilding: { picksSent: 0, veteransReceived: 0 },
	};
	const trades = (await idb.cache.events.getAll()).filter(
		(event) => event.type === "trade",
	);
	for (const event of trades) {
		for (const k of [0, 1] as const) {
			const receiver = flows[strategyOf(event.tids[k])];
			const sender = flows[strategyOf(event.tids[k === 0 ? 1 : 0])];
			for (const asset of event.teams?.[k].assets ?? []) {
				if ("dpid" in asset) {
					sender.picksSent += 1;
				} else if (await isVeteran(asset.pid)) {
					receiver.veteransReceived += 1;
				}
			}
		}
	}
	return { flows, trades: trades.length };
};

let result: Awaited<ReturnType<typeof tradeFlows>>;

beforeAll(async () => {
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	const restore = seedMathRandom(SEED);
	await createSimLeague("Intent");
	await newPhase(PHASE.REGULAR_SEASON, {});
	await splitLeague();
	await oweTheLimit();
	g.setWithoutSavingToDB("aiTradesFactor", ATTEMPTS);
	await betweenAiTeams();
	restore();
	result = await tradeFlows();
}, LEAGUE_SETUP_TIMEOUT_MS + SIMULATION_TIMEOUT_MS);
afterAll(cleanup);

// A league split evenly between the two strategies, so each side has the same number of teams and the totals compare directly
describe("AI trades with intent", () => {
	test("the league still trades", () => {
		assert.isAbove(result.trades, ATTEMPTS / 3);
	});

	test("contenders send clearly more draft picks than rebuilders", () => {
		const { contending, rebuilding } = result.flows;
		assert.isAbove(contending.picksSent, CLEAR_MARGIN * rebuilding.picksSent);
	});

	test("contenders take in clearly more veterans than rebuilders", () => {
		const { contending, rebuilding } = result.flows;
		assert.isAbove(
			contending.veteransReceived,
			CLEAR_MARGIN * rebuilding.veteransReceived,
		);
	});

	test("no team ends up owing more firsts than the limit", async () => {
		const picks = await idb.cache.draftPicks.getAll();
		const owed = (await idb.cache.teams.getAll()).map((t) =>
			firstsOwed(picks, t.tid),
		);
		assert.isAtMost(Math.max(...owed), MAX_FUTURE_FIRSTS_OWED);
	});

	test("a team at the limit keeps the firsts it has left", async () => {
		const firsts = await ownFirsts(INDEBTED_TID);
		const away = firsts.filter((dp) => dp.tid !== INDEBTED_TID);
		assert.isAbove(firsts.length, MAX_FUTURE_FIRSTS_OWED);
		assert.isAtMost(away.length, MAX_FUTURE_FIRSTS_OWED);
	});
});
