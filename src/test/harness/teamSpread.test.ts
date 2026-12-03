import "fake-indexeddb/auto";
import { afterAll, describe, test } from "vitest";
import { PHASE, PLAYER } from "../../common/constants.ts";
import type { Player } from "../../common/types/player.ts";
import { idb } from "../../worker/db/idb.ts";
import { setStaleRowChecks } from "../../worker/db/CacheIndexes.ts";
import { getPayrollAmount } from "../../worker/core/contract/index.ts";
import { getCurrentContract } from "../../common/contracts.ts";
import { startAutoPlay } from "../../worker/core/league/autoPlay.ts";
import { setTraitMode } from "../../worker/core/executive/testing/switches.ts";
import { seedMathRandom } from "../simProfile.ts";
import { cleanup, createSimLeague, STARTING_SEASON } from "../smoke-helpers.ts";
import { toGameTuples, type GameTuple } from "./scorecardData.ts";
import getPayroll from "../../worker/core/team/getPayroll.ts";
import teamOvr from "../../worker/core/team/ovr.ts";
import { type TraitMode } from "../../worker/core/executive/testing/internals.ts";

// Diagnosis of how alike teams are. Skipped unless GM_SPREAD_OUT names the result file, with GM_SEED, GM_MODE and GM_SEASONS as in the league run. One league per process.

const env =
	(globalThis as { process?: { env: Record<string, string | undefined> } })
		.process?.env ?? {};

const WRITE_MODULE = "../../../tools/gm-harness/writeResult.ts";
const TIMEOUT_MS = 2 * 60 * 60 * 1000;
const DEFAULT_SEASONS = 20;
const MOVE_EVENTS = new Set(["trade", "freeAgent", "reSigned", "release"]);
const POSITIONS = [
	"QB",
	"RB",
	"WR",
	"TE",
	"OL",
	"DL",
	"LB",
	"CB",
	"S",
	"K",
	"P",
];

// tid is -1 for a free agent
type PlayerRow = [
	season: number,
	tid: number,
	pid: number,
	pos: string,
	ovr: number,
	pot: number,
	age: number,
	contract: number,
	draftYear: number,
	draftRound: number,
	injuryGames: number,
];

// ovr is what the game rates the roster before injuries, groups is the predicted margin each position adds
type TeamRow = {
	season: number;
	tid: number;
	ovr: number;
	groups: Record<string, number>;
	payroll: number;
};

type MoveRow = [season: number, type: string, pids: number[], tids: number[]];

const toPlayerRow = (season: number, p: Player): PlayerRow => {
	const ratings = p.ratings.at(-1)!;
	const contract = getCurrentContract(p);
	return [
		season,
		p.tid,
		p.pid,
		ratings.pos,
		ratings.ovr,
		ratings.pot,
		season - p.born.year,
		contract ? getPayrollAmount(contract) : 0,
		p.draft.year,
		p.draft.round,
		p.injury.gamesRemaining,
	];
};

const toRated = (p: Player) => {
	const ratings = p.ratings.at(-1)!;
	return {
		injury: p.injury,
		ratings: { ovr: ratings.ovr, ovrs: ratings.ovrs, pos: ratings.pos },
	};
};

const toTeamRow = async (
	season: number,
	tid: number,
	roster: Player[],
): Promise<TeamRow> => {
	const rated = roster.map(toRated);
	const groups: Record<string, number> = {};
	for (const pos of POSITIONS) {
		groups[pos] = teamOvr(rated, { onlyPos: pos });
	}
	return {
		season,
		tid,
		ovr: teamOvr(rated),
		groups,
		payroll: await getPayroll(tid),
	};
};

const snapshotRosters = async (season: number) => {
	const players: PlayerRow[] = [];
	const teams: TeamRow[] = [];
	const active = (await idb.cache.teams.getAll()).filter((t) => !t.disabled);
	for (const { tid } of active) {
		const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
		players.push(...roster.map((p) => toPlayerRow(season, p)));
		teams.push(await toTeamRow(season, tid, roster));
	}
	const freeAgents = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);
	players.push(...freeAgents.map((p) => toPlayerRow(season, p)));
	return { players, teams };
};

const collectMoves = async (season: number): Promise<MoveRow[]> => {
	const events = await idb.merged.events.getAll({ season });
	return events
		.filter((event) => MOVE_EVENTS.has(event.type))
		.map((event) => [season, event.type, event.pids ?? [], event.tids ?? []]);
};

const playLeague = async (seasons: number) => {
	const players: PlayerRow[] = [];
	const teams: TeamRow[] = [];
	const games: GameTuple[] = [];
	const moves: MoveRow[] = [];
	for (let k = 0; k < seasons; k++) {
		const season = STARTING_SEASON + k;
		await startAutoPlay(season, PHASE.REGULAR_SEASON, {});
		const rosters = await snapshotRosters(season);
		players.push(...rosters.players);
		teams.push(...rosters.teams);
		await startAutoPlay(season, PHASE.PLAYOFFS, {});
		await idb.cache.flush();
		games.push(...toGameTuples(await idb.merged.games.getAll({ season })));
		console.log(`[spread] season ${k + 1} of ${seasons}`);
	}
	// An offseason's events carry the season that just ended, so they are read once every season is played
	for (let k = 0; k < seasons; k++) {
		moves.push(...(await collectMoves(STARTING_SEASON + k)));
	}
	return { players, teams, games, moves };
};

describe.skipIf(env.GM_SPREAD_OUT === undefined)("team spread league", () => {
	test(
		"plays one seeded league and writes rosters, games and moves",
		{ timeout: TIMEOUT_MS },
		async () => {
			const seed = Number(env.GM_SEED ?? 1);
			const mode = (env.GM_MODE ?? "drawn") as TraitMode;
			setTraitMode(mode);
			const undos = [seedMathRandom(seed), setStaleRowChecks(false)];
			try {
				await createSimLeague();
				const played = await playLeague(
					Number(env.GM_SEASONS ?? DEFAULT_SEASONS),
				);
				const { writeResult } = (await import(
					/* @vite-ignore */ WRITE_MODULE
				)) as { writeResult: (path: string, data: unknown) => Promise<void> };
				await writeResult(env.GM_SPREAD_OUT!, { seed, mode, ...played });
			} finally {
				for (const undo of undos.reverse()) {
					undo();
				}
				setTraitMode("drawn");
			}
		},
	);
	afterAll(cleanup);
});
