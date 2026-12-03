import "fake-indexeddb/auto";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { PHASE } from "../../../../../common/constants.ts";
import type { Executive } from "../../../../../common/executiveTypes.ts";
import { cleanup, createAndSim } from "../../../../../test/smoke-helpers.ts";
import connectMeta from "../../../../db/connectMeta.ts";
import { idb } from "../../../../db/idb.ts";
import { SafeIdb } from "../../../../db/SafeIdb.ts";
import g from "../../../../util/g.ts";
import { getPayrollSeason } from "../../../../util/getPayrollSeason.ts";
import { startAutoPlay } from "../../../league/autoPlay.ts";
import { loadTransactions } from "../../view/loadTransactions.ts";
import { eventMark, buildEvidenceInput } from "./build.ts";
import { clearEvidenceCaches } from "./clear.ts";
import { currentGms, loadLeagueEvidence } from "./league.ts";
import { loadSeasonFactsRange } from "./seasonFacts.ts";
import type { GmEvidence } from "../../../../../common/executiveEvidenceTypes.ts";
import { withLeaguePercentiles } from "./percentiles.ts";
import { computeEvidence } from "./roster.ts";

const STARTING_SEASON = 2016;
const SEASONS_BEFORE_FIRST_READ = 2;
const SIM_TIMEOUT_MS = 20 * 60 * 1000;
const TRANSACTIONS_SHOWN = 50;

const readAllEvents = async (first: number, last: number) => {
	const events = [];
	for (let season = first; season <= last; season++) {
		events.push(...(await idb.merged.events.getAll({ season })));
	}
	return events;
};

// The way the evidence was read before any memo, from the stores each time
const freshEvidence = async () => {
	const gms = await currentGms();
	const season = g.get("season");
	const events = await readAllEvents(STARTING_SEASON, season);
	const inputs = new Map(
		await Promise.all(
			gms.map(async ({ executive, tid }) => {
				const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
				const own = events.filter((e) => e.tids?.includes(tid));
				const pids = own.flatMap((e) => e.pids ?? []);
				const found = await idb.merged.players.getAll({ pids });
				const input = buildEvidenceInput({
					tenures: executive.tenures.filter((t) => t.tid === tid),
					tid,
					season,
					phase: g.get("phase"),
					payrollSeason: getPayrollSeason(),
					salaryCap: g.get("salaryCap"),
					events: own,
					players: new Map([...found, ...roster].map((p) => [p.pid, p])),
					roster,
				});
				return [executive.eid, input] as const;
			}),
		),
	);
	const raw = new Map(
		[...inputs].map(([eid, input]) => [eid, computeEvidence(input)] as const),
	);
	const withPercentiles = withLeaguePercentiles(raw);
	return new Map<number, GmEvidence>(
		[...inputs].map(([eid, input]) => [
			eid,
			{
				metrics: withPercentiles.get(eid)!,
				arrivedCount: input.roster.filter((p) => p.arrival !== "inherited")
					.length,
				rosterCount: input.roster.length,
			},
		]),
	);
};

const FACT_TYPES = new Set(["trade", "freeAgent", "reSigned", "draft"]);

const freshTransactionIds = async (gm: Executive) => {
	const season = g.get("season");
	const events = await readAllEvents(STARTING_SEASON, season);
	return events
		.filter((e) => e.type !== "reSigned" && eventMark(e) !== undefined)
		.filter((e) => gm.tenures.some((t) => e.tids?.includes(t.tid)))
		.map((e) => e.eid)
		.toSorted((a, b) => b - a)
		.slice(0, TRANSACTIONS_SHOWN);
};

beforeAll(async () => {
	// Test files in a project share a worker, so earlier ones can leave a mocked idb.league or a closed idb.meta behind
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	await createAndSim({ numSeasons: SEASONS_BEFORE_FIRST_READ });
}, SIM_TIMEOUT_MS);
afterAll(cleanup);

describe("league evidence over a multi-season sim", () => {
	test(
		"evidence read through the memos equals a fresh full read, before and after another season",
		async () => {
			const first = await loadLeagueEvidence();
			assert.isTrue(
				[...first.values()].some((evidence) =>
					evidence.metrics.some(
						(m) => m.key === "avgAgeAcquired" && m.base > 0,
					),
				),
				"the sim made no moves, so the comparison would prove nothing",
			);
			assert.deepStrictEqual(await loadLeagueEvidence(), await freshEvidence());

			await startAutoPlay(
				STARTING_SEASON + SEASONS_BEFORE_FIRST_READ + 1,
				PHASE.PRESEASON,
				{},
			);
			assert.deepStrictEqual(await loadLeagueEvidence(), await freshEvidence());

			clearEvidenceCaches();
			assert.deepStrictEqual(await loadLeagueEvidence(), await freshEvidence());
		},
		SIM_TIMEOUT_MS,
	);

	test("the season facts hold every trade, signing, re-sign and draft pick, and the players they name", async () => {
		const season = g.get("season");
		const facts = await loadSeasonFactsRange(STARTING_SEASON, season);
		const fresh = await readAllEvents(STARTING_SEASON, season);
		const wanted = fresh.filter((event) => FACT_TYPES.has(event.type));
		assert.isTrue(wanted.some((event) => event.type === "reSigned"));
		assert.isTrue(wanted.some((event) => event.type === "draft"));
		assert.deepStrictEqual(
			facts.flatMap((f) => f.events.map((event) => event.eid)),
			wanted.map((event) => event.eid),
		);
		for (const { events, players } of facts) {
			for (const pid of events.flatMap((event) => event.pids ?? [])) {
				assert.isTrue(players.has(pid), `no facts for player ${pid}`);
			}
		}
	});

	test("the transactions list of every GM equals a fresh read", async () => {
		let listed = 0;
		for (const { executive } of await currentGms()) {
			const rows = await loadTransactions(executive, TRANSACTIONS_SHOWN);
			listed += rows.length;
			const fresh = await freshTransactionIds(executive);
			assert.deepStrictEqual(
				rows.map((row) => row.eid),
				fresh.filter((eid) => rows.some((row) => row.eid === eid)),
			);
		}
		assert.isAbove(listed, 0);
	});
});
