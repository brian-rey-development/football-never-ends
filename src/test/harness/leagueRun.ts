import "fake-indexeddb/auto";
import { PHASE } from "../../common/constants.ts";
import type { EventBBGM } from "../../common/types/events.ts";
import type { Executive } from "../../common/executiveTypes.ts";
import type { Player } from "../../common/types/player.ts";
import { idb } from "../../worker/db/idb.ts";
import { setStaleRowChecks } from "../../worker/db/CacheIndexes.ts";
import g from "../../worker/util/g.ts";
import { actualPhase } from "../../worker/util/actualPhase.ts";
import { startAutoPlay } from "../../worker/core/league/autoPlay.ts";
import { getPayrollAmount } from "../../worker/core/contract/index.ts";
import { getCurrentContract } from "../../common/contracts.ts";
import {
	setGmTurnover,
	setTraitMode,
} from "../../worker/core/executive/testing/switches.ts";
import {
	type EvidenceInput,
	type EvidenceMetric,
} from "../../common/executiveEvidenceTypes.ts";
import { getFingerprint, seedMathRandom } from "../simProfile.ts";
import { extractDecisions } from "./decisions.ts";
import { collectStrategyFields } from "./strategyFields.ts";
import { createSimLeague, STARTING_SEASON } from "../smoke-helpers.ts";
import {
	toGameTuples,
	toPlayerTables,
	toStatsPlayers,
	type GameTuple,
	type ScorecardData,
} from "./scorecardData.ts";
import {
	toRunResult,
	type CollectedTeamSeason,
	type Decisions,
	type CollectedTrade,
	type GmExitRow,
	type GmRow,
	type GmTradesSeason,
	type RunResult,
} from "./runResult.ts";
import { isTrade, toTradeSides, type FirstsLedger } from "./tradeSides.ts";
import getPayroll from "../../worker/core/team/getPayroll.ts";
import { gmInCharge } from "../../worker/core/executive/testing/internals.ts";
import { type TraitMode } from "../../worker/core/executive/testing/internals.ts";
import { computeEvidence } from "../../worker/core/executive/testing/internals.ts";
import { loadEvidenceInput } from "../../worker/core/executive/testing/internals.ts";

// Outside of src, so it can use Node types. The specifier is a variable so the web type check does not follow it.
const WRITE_MODULE = "../../../tools/gm-harness/writeResult.ts";

export type LeagueRunOptions = {
	seed: number;
	seasons: number;
	mode: TraitMode;
	snapshotSeasons: number[];
	// Keeps the rows the league scorecard reads. It costs a flush of the cache after every season and about 3 MB in a twenty season result, so only a scorecard round asks for it.
	collectScorecard?: boolean;
	// Lets GMs be fired and retire, as they do in a real league. The trait gates follow one GM per team for the whole run, so their rounds leave it off.
	turnover?: boolean;
};

export const writeRunResult = async (path: string, result: RunResult) => {
	const { writeResult } = (await import(/* @vite-ignore */ WRITE_MODULE)) as {
		writeResult: (path: string, data: unknown) => Promise<void>;
	};
	await writeResult(path, result);
};

const gmRows = (executives: readonly Executive[]): GmRow[] =>
	executives.flatMap((gm) => {
		const tid = gm.tenures[0]?.tid;
		return gm.role === "gm" && tid !== undefined
			? [{ eid: gm.eid, tid, archetype: gm.archetype, traits: gm.traits }]
			: [];
	});

const activeTids = async () =>
	(await idb.cache.teams.getAll()).filter((t) => !t.disabled).map((t) => t.tid);

const rookiePayrollOf = (roster: readonly Player[]) =>
	roster.reduce((total, p) => {
		const contract = getCurrentContract(p);
		return contract?.type === "rookie"
			? total + getPayrollAmount(contract)
			: total;
	}, 0);

// The trade intent and GM turnover block of collectSeason
const gmTradesSeason = async (
	season: number,
	tid: number,
	executives: readonly Executive[],
): Promise<GmTradesSeason> => {
	const t = await idb.cache.teams.get(tid);
	const gm = gmInCharge(executives, tid, {
		season,
		phase: PHASE.REGULAR_SEASON,
	});
	return {
		strategy: t?.strategy ?? "rebuilding",
		...(gm ? { gmEid: gm.eid } : {}),
	};
};

const collectSeason = async (
	season: number,
): Promise<CollectedTeamSeason[]> => {
	const rows: CollectedTeamSeason[] = [];
	const executives = await idb.cache.executives.getAll();
	for (const tid of await activeTids()) {
		const ts = await idb.cache.teamSeasons.indexGet("teamSeasonsBySeasonTid", [
			season,
			tid,
		]);
		if (ts) {
			const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
			rows.push({
				season,
				tid,
				won: ts.won,
				lost: ts.lost,
				tied: ts.tied,
				playoffRoundsWon: ts.playoffRoundsWon,
				payroll: await getPayroll(tid),
				salaryCap: g.get("salaryCap"),
				rookiePayroll: rookiePayrollOf(roster),
				rosterSize: roster.length,
				...(await gmTradesSeason(season, tid, executives)),
				// Strategy, age and market, for the strategy gate
				...(await collectStrategyFields(tid, roster)),
			});
		}
	}
	return rows;
};

const pickRoundsOf = (event: EventBBGM) =>
	event.type === "trade"
		? (event.teams ?? []).flatMap(({ assets }) =>
				assets.flatMap((asset) => ("dpid" in asset ? [asset.round] : [])),
			)
		: [];

const bornYears = async (events: readonly EventBBGM[]) => {
	const pids = events.flatMap((event) => event.pids ?? []);
	const players = await idb.merged.players.getAll({ pids });
	return new Map(players.map((p) => [p.pid, p.born.year]));
};

const collectTrades = async (seasons: number[]): Promise<CollectedTrade[]> => {
	await idb.cache.flush();
	const trades: CollectedTrade[] = [];
	const ledger: FirstsLedger = new Map();
	for (const season of seasons) {
		const events = (await idb.merged.events.getAll({ season }))
			.filter(isTrade)
			.toSorted((a, b) => a.eid - b.eid);
		const born = await bornYears(events);
		for (const event of events) {
			trades.push({
				season,
				tids: event.tids,
				pickRounds: pickRoundsOf(event),
				...toTradeSides(event, born, ledger),
			});
		}
	}
	return trades;
};

const collectGmExits = async (): Promise<GmExitRow[]> =>
	(await idb.cache.executives.getAll()).flatMap((gm) =>
		gm.tenures.flatMap((tenure) =>
			tenure.end && tenure.endReason
				? [
						{
							eid: gm.eid,
							tid: tenure.tid,
							season: tenure.end.season,
							reason: tenure.endReason,
						},
					]
				: [],
		),
	);

const DECISION_EVENTS = new Set(["draft", "freeAgent", "reSigned"]);

const collectDecisions = async (
	seasons: number[],
	tids: ReadonlySet<number>,
): Promise<Decisions> => {
	await idb.cache.flush();
	const events: EventBBGM[] = [];
	for (const season of seasons) {
		const inSeason = await idb.merged.events.getAll({ season });
		events.push(...inSeason.filter((event) => DECISION_EVENTS.has(event.type)));
	}
	const pids = events.flatMap((event) => event.pids ?? []);
	const players = await idb.merged.players.getAll({ pids });
	return extractDecisions(
		{ events, players: new Map(players.map((p) => [p.pid, p])) },
		tids,
	);
};

// Box scores are deleted when the next regular season starts, so each season's games are read before it does
const collectGames = async (season: number): Promise<GameTuple[]> => {
	await idb.cache.flush();
	return toGameTuples(await idb.merged.games.getAll({ season }));
};

const collectScorecard = async (
	games: GameTuple[],
	seasons: number[],
): Promise<ScorecardData> => {
	await idb.cache.flush();
	const players = await idb.merged.players.getAll({ activeAndRetired: true });
	return { games, ...toPlayerTables(toStatsPlayers(players), seasons) };
};

const loadInputs = async () => {
	await idb.cache.flush();
	const executives = await idb.cache.executives.getAll();
	const at = { season: g.get("season"), phase: actualPhase() };
	const inputs: Record<number, EvidenceInput> = {};
	for (const tid of await activeTids()) {
		const gm = gmInCharge(executives, tid, at);
		if (gm) {
			inputs[tid] = await loadEvidenceInput(gm, tid);
		}
	}
	return inputs;
};

const snapshot = async () => {
	const inputs = await loadInputs();
	const evidence: Record<number, EvidenceMetric[]> = {};
	for (const [tid, input] of Object.entries(inputs)) {
		evidence[Number(tid)] = computeEvidence(input);
	}
	return { evidence, inputs };
};

const timed = async <T>(label: string, run: () => Promise<T>) => {
	const start = performance.now();
	try {
		return await run();
	} finally {
		console.log(
			`[harness] ${label} ${Math.round(performance.now() - start)}ms`,
		);
	}
};

const play = async (options: LeagueRunOptions) => {
	const teamSeasons: CollectedTeamSeason[] = [];
	const games: GameTuple[] = [];
	const evidence: RunResult["evidence"] = {};
	let inputs: RunResult["inputs"] = {};
	for (let k = 1; k <= options.seasons; k++) {
		await timed(`season ${k}`, () =>
			startAutoPlay(STARTING_SEASON + k, PHASE.PRESEASON, {}),
		);
		teamSeasons.push(...(await collectSeason(STARTING_SEASON + k - 1)));
		if (options.collectScorecard) {
			games.push(...(await collectGames(STARTING_SEASON + k - 1)));
		}
		if (options.snapshotSeasons.includes(k)) {
			evidence[String(k)] = await timed(
				`snapshot ${k}`,
				async () => (await snapshot()).evidence,
			);
		}
	}
	inputs = await timed("final inputs", loadInputs);
	return { teamSeasons, games, evidence, inputs };
};

// Plays one season at a time, so a season's results are read before the next one changes rosters. One league per process, because module level caches survive a league.
export const runLeague = async (options: LeagueRunOptions) => {
	setTraitMode(options.mode);
	setGmTurnover(options.turnover === true);
	// Not vi.spyOn, which keeps every call and result in memory and runs out of heap over many seasons
	const undos = [seedMathRandom(options.seed), setStaleRowChecks(false)];
	try {
		await createSimLeague();
		const gms = gmRows(await idb.cache.executives.getAll());
		const played = await play(options);
		const seasons = Array.from(
			{ length: options.seasons },
			(_, i) => STARTING_SEASON + i,
		);
		return toRunResult({
			seed: options.seed,
			mode: options.mode,
			fingerprint: await getFingerprint(),
			gms,
			numPlayoffRounds: g.get("numGamesPlayoffSeries", seasons.at(-1)!).length,
			teamSeasons: played.teamSeasons,
			trades: await collectTrades(seasons),
			decisions: await collectDecisions(
				seasons,
				new Set(gms.map((gm) => gm.tid)),
			),
			evidence: played.evidence,
			inputs: played.inputs,
			gmExits: await collectGmExits(),
			...(options.collectScorecard
				? { scorecard: await collectScorecard(played.games, seasons) }
				: {}),
		});
	} finally {
		for (const undo of undos.reverse()) {
			undo();
		}
		setTraitMode("drawn");
		setGmTurnover(true);
	}
};
