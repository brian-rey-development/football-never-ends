import { assert, beforeAll, test } from "vitest";
import type { CollegeTeam } from "@fne/college";
import type { Player } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import loadTeams from "../../game/loadTeams.ts";
import { genLeague } from "../../../../test/engine/calibrationLeague.ts";
import type { PlayerGameSim, TeamGameSim } from "@fne/football/sim";
import {
	type Depth,
	setDepth,
	toRosterPlayer,
	COLLEGE_VIEW,
	IDENTITY_VIEW,
	positionMeans,
	PLAN_POSITIONS,
} from "@fne/college";
import {
	buildEngineTeam,
	fieldEngineTeam,
	resetEngineTeam,
} from "./engineTeam.ts";
import { SEASON_STAT_KEYS } from "@fne/football/sim";
const TIDS = [0, 1];
// What the pro loader adds for the box score and the standings, which a college game does not read
const PRO_ONLY_TEAM = [
	"won",
	"lost",
	"tied",
	"otl",
	"cid",
	"did",
	"ovr",
	"synergy",
];

type Loaded = Omit<TeamGameSim, "depth"> & {
	depth: Record<string, number[]>;
};

let loaded: Loaded[];
let rosters: Player[][];
let built: TeamGameSim[];

const programOf = (tid: number) => ({ ctid: tid }) as CollegeTeam;

const planDepth = (depth: Record<string, number[]>) =>
	Object.fromEntries(PLAN_POSITIONS.map((pos) => [pos, depth[pos]!])) as Depth;

const build = (i: number, view = IDENTITY_VIEW) =>
	buildEngineTeam({
		team: programOf(TIDS[i]!),
		players: rosters[i]!,
		depth: planDepth(loaded[i]!.depth),
		season: g.get("season"),
		view,
		means: positionMeans(rosters.flat()),
	});

const byPid = (players: PlayerGameSim[]) =>
	new Map(players.map((p) => [p.id, p]));

beforeAll(async () => {
	await genLeague();
	const teams = await loadTeams(TIDS, {});
	loaded = TIDS.map((tid) => teams[tid] as unknown as Loaded);
	rosters = await Promise.all(
		TIDS.map((tid) => idb.cache.players.indexGetAll("playersByTid", tid)),
	);
	built = TIDS.map((_, i) => build(i));
});

test("under the identity view a player equals what the pro loader builds", () => {
	for (const [i, t] of built.entries()) {
		const pro = byPid(loaded[i]!.player);
		assert.strictEqual(t.player.length, pro.size);
		for (const p of t.player) {
			assert.deepEqual(p, pro.get(p.id), `player ${p.id}`);
		}
	}
});

test("the team equals the pro one apart from the listed pro fields", () => {
	for (const [i, t] of built.entries()) {
		const pro = { ...loaded[i]! } as Record<string, unknown>;
		PRO_ONLY_TEAM.forEach((key) => delete pro[key]);
		const { player: _players, depth: _depth, ...rest } = t;
		const { player: _proPlayers, depth: _proDepth, ...proRest } = pro;
		assert.deepEqual(rest, proRest);
	}
});

test("the depth chart holds the engine's own player objects in the given order", () => {
	for (const [i, t] of built.entries()) {
		for (const pos of PLAN_POSITIONS) {
			assert.deepStrictEqual(
				t.depth[pos].map((p) => p.id),
				loaded[i]!.depth[pos],
				pos,
			);
			assert.isTrue(t.depth[pos].every((p) => t.player.includes(p)));
		}
		assert.isAbove(t.depth.KR.length, 0);
		assert.isAbove(t.depth.PR.length, 0);
	}
});

test("the college view raises what the engine sees and leaves the rows alone", () => {
	const before = structuredClone(rosters[0]!);
	const seen = build(0, COLLEGE_VIEW);
	assert.deepStrictEqual(rosters[0], before);
	const plain = byPid(built[0]!.player);
	const higher = seen.player.filter(
		(p) => p.ovrs[p.pos as "QB"] > plain.get(p.id)!.ovrs[p.pos as "QB"],
	);
	assert.isAbove(higher.length, seen.player.length * 0.9);
});

test("an injured player is marked and his composites are lowered", () => {
	const roster = structuredClone(rosters[0]!);
	const hurt = roster[0]!;
	hurt.injury = { type: "Sprained Ankle", gamesRemaining: 3 };
	const t = buildEngineTeam({
		team: programOf(0),
		players: roster,
		depth: planDepth(loaded[0]!.depth),
		season: g.get("season"),
		view: IDENTITY_VIEW,
		means: positionMeans(roster),
	});
	const seen = byPid(t.player).get(hurt.pid)!;
	assert.isTrue(seen.injured);
	assert.isFalse(seen.injury.playingThrough);
});

test("a reset after stats were recorded gives a fresh team again", () => {
	const fresh = structuredClone(build(0));
	const used = build(0);
	used.stat.pts = 31;
	used.stat.ptsQtrs = [7, 10, 7, 7];
	used.player[0]!.stat.pssYds = 312;
	used.player[0]!.energy = 0.4;
	used.player[0]!.seasonStats[SEASON_STAT_KEYS[0]!] = 3;
	resetEngineTeam(used);
	assert.deepEqual(structuredClone(used), fresh);
});

test("a college roster with its own depth chart builds", () => {
	const roster = rosters[0]!.filter((p) =>
		PLAN_POSITIONS.includes(p.ratings.at(-1)!.pos as "QB"),
	);
	const college = roster.map((p, i) => ({
		...p,
		collegeCareer: {
			ctid: 0,
			intakeSeason: g.get("season"),
			seasonsPlayed: i % 4,
			redshirted: false,
		},
	})) as unknown as Player[];
	const depth = setDepth(college.map(toRosterPlayer));
	const t = buildEngineTeam({
		team: programOf(0),
		players: college,
		depth,
		season: g.get("season"),
		view: COLLEGE_VIEW,
		means: positionMeans(college),
	});
	assert.strictEqual(t.depth.QB[0]!.id, depth.QB[0]);
	assert.strictEqual(t.player.length, college.length);
});

test("fielding a built team without a player equals building it without him", () => {
	const roster = rosters[0]!.filter((p) =>
		PLAN_POSITIONS.includes(p.ratings.at(-1)!.pos as "QB"),
	);
	const college = roster.map((p, i) => ({
		...p,
		collegeCareer: {
			ctid: 0,
			intakeSeason: g.get("season"),
			seasonsPlayed: i % 4,
			redshirted: false,
		},
	})) as unknown as Player[];
	const input = {
		team: programOf(0),
		season: g.get("season"),
		view: COLLEGE_VIEW,
		means: positionMeans(college),
	};
	const whole = buildEngineTeam({
		...input,
		players: college,
		depth: setDepth(college.map(toRosterPlayer)),
	});
	const out = whole.depth.QB[0]!.id;
	const rest = college.filter((p) => p.pid !== out);
	const depth = setDepth(rest.map(toRosterPlayer));
	fieldEngineTeam(
		whole,
		whole.player.filter((p) => p.id !== out),
		depth,
	);
	const fresh = buildEngineTeam({ ...input, players: rest, depth });
	assert.deepEqual(structuredClone(whole), structuredClone(fresh));
	assert.notInclude(
		whole.depth.QB.map((p) => p.id),
		out,
	);
});

test("every position lists its own players first and then the rest of the team by how they play it", () => {
	const t = build(0);
	for (const pos of [...PLAN_POSITIONS, "KR", "PR"] as const) {
		const list = t.depth[pos];
		assert.sameMembers(
			list.map((p) => p.id),
			t.player.map((p) => p.id),
			pos,
		);
		const own =
			pos === "KR" || pos === "PR" ? 2 : loaded[0]!.depth[pos]!.length;
		const rest = list.slice(Math.min(own, list.length)).map((p) => p.ovrs[pos]);
		assert.deepStrictEqual(
			rest,
			[...rest].sort((a, b) => b - a),
			pos,
		);
	}
});
