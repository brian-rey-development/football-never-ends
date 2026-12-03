import { makeSeededRandom } from "@fne/kernel";
import { describe, test } from "vitest";
import type { Player } from "../../common/types/player.ts";
import { idb } from "../../worker/db/idb.ts";
import helpers from "../../worker/util/helpers.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { genLeague, initGameSim } from "../engine/calibrationLeague.ts";
import develop from "../../worker/core/player/develop.ts";
import ovr from "../../worker/core/team/ovr.ts";

// Diagnosis of how many points of margin a rating point buys in the game sim. One generated league, where one team's quarterback or position group is changed and the team replays the same opponents. Skipped unless GM_POINTS_OUT names the result file, with GM_SEED, GM_GAMES per cell and GM_TIDS for the teams to change.

const env =
	(globalThis as { process?: { env: Record<string, string | undefined> } })
		.process?.env ?? {};

const WRITE_MODULE = "../../../tools/gm-harness/writeResult.ts";
const TIMEOUT_MS = 2 * 60 * 60 * 1000;
const RATING_KEYS = [
	"hgt",
	"stre",
	"spd",
	"endu",
	"thv",
	"thp",
	"tha",
	"bsc",
	"elu",
	"rtr",
	"hnd",
	"rbk",
	"pbk",
	"pcv",
	"tck",
	"prs",
	"rns",
	"kpw",
	"kac",
	"ppw",
	"pac",
] as const;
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
const GROUPS: Record<string, string[]> = {
	QB: ["QB"],
	OL: ["OL"],
	DL: ["DL"],
	LB: ["LB"],
	DB: ["CB", "S"],
	REC: ["WR", "TE"],
	RB: ["RB"],
	ALL: POSITIONS,
};
const BOOST = 4;
// A whole roster moves the margin about seven times as far as one group, so it gets a smaller step to stay inside the range real teams cover
const WHOLE_ROSTER_BOOST = 1;
const MAX_RATING = 100;
const LADDER_STEPS = 9;
const PASS_STATS = ["pss", "pssCmp", "pssYds", "pssTD", "pssInt", "pssSk"];

type Ratings = Player["ratings"][number];
type Cell = {
	label: string;
	games: number;
	margin: number;
	marginSq: number;
	wins: number;
	pts: number;
	oppPts: number;
	qbOvr: number;
	teamMov: number;
	groupOvr: Record<string, number>;
	pass: Record<string, number>;
};

const rosterOf = (tid: number) =>
	idb.cache.players.indexGetAll("playersByTid", tid);

// The predicted margin of the roster before it is rounded to a team rating
const teamMov = async (tid: number) => {
	const rated = (await rosterOf(tid)).map((p) => {
		const ratings = p.ratings.at(-1)!;
		return {
			injury: p.injury,
			ratings: { ovr: ratings.ovr, ovrs: ratings.ovrs, pos: ratings.pos },
		};
	});
	const intercept = ovr([], { onlyPos: "none" });
	let mov = intercept;
	for (const pos of POSITIONS) {
		mov += ovr(rated, { onlyPos: pos }) - intercept;
	}
	return mov;
};

const startersOf = async (tid: number, pos: string) => {
	const t = (await idb.cache.teams.get(tid))!;
	const depth = t.depth as Record<string, number[]>;
	const byPid = new Map((await rosterOf(tid)).map((p) => [p.pid, p]));
	return (depth[pos] ?? []).flatMap((pid) => byPid.get(pid) ?? []);
};

const qbOvrOf = async (tid: number) =>
	(await startersOf(tid, "QB"))[0]?.ratings.at(-1)?.ovr ?? Number.NaN;

const meanOvr = (players: Player[]) =>
	players.reduce((sum, p) => sum + p.ratings.at(-1)!.ovr, 0) / players.length;

const groupOvrs = async (tid: number) => {
	const roster = await rosterOf(tid);
	const out: Record<string, number> = {};
	for (const [group, positions] of Object.entries(GROUPS)) {
		out[group] = meanOvr(
			roster.filter((p) => positions.includes(p.ratings.at(-1)!.pos)),
		);
	}
	return out;
};

// Keeps the position, so a changed player stays where the depth chart has him
const setRatings = async (p: Player, next: Ratings) => {
	const pos = p.ratings.at(-1)!.pos;
	p.ratings[p.ratings.length - 1] = next;
	develop(p, 0, false, DEFAULT_LEVEL, true);
	const row = p.ratings.at(-1)!;
	row.pos = pos;
	row.ovr = (row.ovrs as Record<string, number>)[pos]!;
	await idb.cache.players.put(p);
};

const shifted = (ratings: Ratings, delta: number): Ratings => {
	const next = helpers.deepCopy(ratings) as Ratings & Record<string, number>;
	for (const key of RATING_KEYS) {
		next[key] = Math.min(MAX_RATING, Math.max(0, next[key]! + delta));
	}
	return next;
};

const shiftGroup = async (tid: number, positions: string[], delta: number) => {
	const roster = await rosterOf(tid);
	const original = new Map<number, Ratings>();
	for (const p of roster) {
		const ratings = p.ratings.at(-1)!;
		if (positions.includes(ratings.pos)) {
			original.set(p.pid, helpers.deepCopy(ratings));
			await setRatings(p, shifted(ratings, delta));
		}
	}
	return async () => {
		for (const p of await rosterOf(tid)) {
			const ratings = original.get(p.pid);
			if (ratings) {
				await setRatings(p, ratings);
			}
		}
	};
};

const playCell = async (
	label: string,
	tid: number,
	opponents: number[],
	games: number,
	seed: number,
): Promise<Cell> => {
	const cell: Cell = {
		label,
		games,
		margin: 0,
		marginSq: 0,
		wins: 0,
		pts: 0,
		oppPts: 0,
		qbOvr: await qbOvrOf(tid),
		teamMov: await teamMov(tid),
		groupOvr: await groupOvrs(tid),
		pass: Object.fromEntries(PASS_STATS.map((key) => [key, 0])),
	};
	// Every cell of a team starts from the same seed and meets the same opponents in the same order
	Math.random = makeSeededRandom(seed);
	for (let i = 0; i < games; i++) {
		const opp = opponents[i % opponents.length]!;
		const side = i % 2;
		const { sim } = await initGameSim(
			side === 0 ? [tid, opp] : [opp, tid],
			false,
		);
		const result = sim.run();
		const mine = result.team[side]!.stat as Record<string, number>;
		const theirs = result.team[1 - side]!.stat as Record<string, number>;
		const margin = mine.pts! - theirs.pts!;
		cell.margin += margin;
		cell.marginSq += margin ** 2;
		cell.wins += margin > 0 ? 1 : margin === 0 ? 0.5 : 0;
		cell.pts += mine.pts!;
		cell.oppPts += theirs.pts!;
		for (const key of PASS_STATS) {
			cell.pass[key]! += mine[key] ?? 0;
		}
	}
	return cell;
};

const leagueQbs = async () => {
	const players = await idb.cache.players.getAll();
	return players
		.filter((p) => p.tid >= 0 && p.ratings.at(-1)!.pos === "QB")
		.map((p) => helpers.deepCopy(p.ratings.at(-1)!))
		.sort((a, b) => a.ovr - b.ovr);
};

const ladderOf = (qbs: Ratings[]) =>
	Array.from({ length: LADDER_STEPS }, (_, i) => {
		const index = Math.round((i * (qbs.length - 1)) / (LADDER_STEPS - 1));
		return qbs[index]!;
	});

const qbLadder = async (
	tid: number,
	opponents: number[],
	games: number,
	seed: number,
) => {
	const cells: Cell[] = [];
	const starter = (await startersOf(tid, "QB"))[0]!;
	const original = helpers.deepCopy(starter.ratings.at(-1)!);
	for (const donor of ladderOf(await leagueQbs())) {
		await setRatings(starter, helpers.deepCopy(donor));
		cells.push(await playCell(`qb:${donor.ovr}`, tid, opponents, games, seed));
	}
	await setRatings(starter, original);
	return cells;
};

const groupShifts = async (
	tid: number,
	opponents: number[],
	games: number,
	seed: number,
) => {
	const cells: Cell[] = [];
	for (const [group, positions] of Object.entries(GROUPS)) {
		for (const side of ["lo", "hi"]) {
			const size = group === "ALL" ? WHOLE_ROSTER_BOOST : BOOST;
			const undo = await shiftGroup(
				tid,
				positions,
				side === "lo" ? -size : size,
			);
			cells.push(
				await playCell(`${group}:${side}`, tid, opponents, games, seed),
			);
			await undo();
		}
	}
	return cells;
};

const leagueTable = async (numTeams: number) => {
	const rows = [];
	for (let tid = 0; tid < numTeams; tid++) {
		rows.push({
			tid,
			teamMov: await teamMov(tid),
			qbOvr: await qbOvrOf(tid),
			groupOvr: await groupOvrs(tid),
		});
	}
	return rows;
};

describe.skipIf(env.GM_POINTS_OUT === undefined)("rating to points", () => {
	test(
		"changes one team and replays the same opponents",
		{ timeout: TIMEOUT_MS },
		async () => {
			const seed = Number(env.GM_SEED ?? 1);
			const games = Number(env.GM_GAMES ?? 400);
			const tids = (env.GM_TIDS ?? "0").split(",").map(Number);
			const original = Math.random;
			try {
				Math.random = makeSeededRandom(seed);
				const numTeams = await genLeague();
				const league = await leagueTable(numTeams);
				const teams = [];
				for (const tid of tids) {
					const opponents = league
						.map((row) => row.tid)
						.filter((t) => t !== tid);
					const base = await playCell("base", tid, opponents, games, seed);
					const ladder = await qbLadder(tid, opponents, games, seed);
					const shifts = await groupShifts(tid, opponents, games, seed);
					teams.push({ tid, cells: [base, ...ladder, ...shifts] });
					console.log(`[points] team ${tid} done`);
				}
				const { writeResult } = (await import(
					/* @vite-ignore */ WRITE_MODULE
				)) as { writeResult: (path: string, data: unknown) => Promise<void> };
				await writeResult(env.GM_POINTS_OUT!, { seed, games, league, teams });
			} finally {
				Math.random = original;
			}
		},
	);
});
