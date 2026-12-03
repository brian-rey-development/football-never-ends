import { assert, beforeAll, test } from "vitest";
import { realGauss } from "../../../../common/random.ts";
import type { CollegeCareer, CollegeTeam } from "@fne/college";
import type {
	Player,
	PlayerBioInfoProcessed,
} from "../../../../common/types/player.ts";
import { resetG } from "../../../../test/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import {
	setDepth,
	STARTERS,
	toRosterPlayer,
	PLAN_POSITIONS,
	type PlanPosition,
	POSITION_PLAN,
	withSeededStream,
	chooseTransfers,
	MIN_ROSTER,
	TRANSFER_RULES,
	type TransferMove,
	type TransferRules,
} from "@fne/college";
import { createPrograms } from "../ports/programs.ts";
const SEASON = 2030;
const OLD_COACH_SEASON = SEASON - 5;
const BASE_OVR = 50;
const BASE_SEASONS = 1;
const SEEDS = [21, 22, 23, 24, 25];
const MANY_SEEDS = 20;
const WORLD_PROGRAMS = 24;
const KEPT_AFTER_DEPARTURES = 0.75;
const MIN_SHARE = 0.09;
const MAX_SHARE = 0.16;
const HOME = "Texas, USA";
const NEW_COACH_EVERY = 12;

type Entry = [ovr: number, seasonsPlayed?: number];
type Spec = Partial<Record<PlanPosition, Entry[]>>;

let bioInfo: PlayerBioInfoProcessed;
let nextPid = 1;

const player = (
	ctid: number,
	pos: PlanPosition,
	[ovr, seasonsPlayed = BASE_SEASONS]: Entry,
	rest: Partial<CollegeCareer> = {},
) =>
	({
		pid: nextPid++,
		college: `Program ${ctid}`,
		born: { loc: HOME },
		ratings: [{ ovr, pos, season: SEASON + 1 }],
		collegeCareer: {
			ctid,
			intakeSeason: SEASON - seasonsPlayed,
			seasonsPlayed,
			redshirted: false,
			stars: 3,
			transfers: [],
			seasons: [],
			awards: [],
			...rest,
		},
	}) as unknown as Player;

const usual = (pos: PlanPosition): Entry[] =>
	Array.from(
		{ length: Math.min(STARTERS[pos] + 1, POSITION_PLAN[pos]) },
		() => [BASE_OVR],
	);

const usualAt = (ovr: number): Spec =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [pos, usual(pos).map((): Entry => [ovr])]),
	);

const squad = (ctid: number, spec: Spec = {}) =>
	PLAN_POSITIONS.flatMap((pos) =>
		(spec[pos] ?? usual(pos)).map((entry) => player(ctid, pos, entry)),
	);

const startersOnly = (ovr: number): Spec =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [
			pos,
			Array.from({ length: STARTERS[pos] }, (): Entry => [ovr]),
		]),
	);

const everyone = (ovr: number): Spec =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [
			pos,
			Array.from({ length: POSITION_PLAN[pos] }, (): Entry => [ovr]),
		]),
	);

const teamsOf = (prestiges: number[]): CollegeTeam[] =>
	withSeededStream(1, (rng) =>
		createPrograms(
			rng,
			OLD_COACH_SEASON,
			bioInfo,
			PROGRAMS.slice(0, prestiges.length),
		),
	).map((team, i) => ({ ...team, prestige: prestiges[i]! }));

const newCoach = (team: CollegeTeam): CollegeTeam => ({
	...team,
	regime: { ...team.regime, startSeason: SEASON + 1 },
});

const rules = (rest: Partial<TransferRules>): TransferRules => ({
	...TRANSFER_RULES,
	blockedRate: 0,
	upRate: 0,
	coachRate: 0,
	...rest,
});

const choose = (
	players: Player[],
	teams: CollegeTeam[],
	rest: Partial<TransferRules>,
	seed = 1,
) =>
	withSeededStream(seed, (rng) =>
		chooseTransfers(rng, players, teams, SEASON, rules(rest)),
	);

const nth = (players: Player[], ctid: number, pos: PlanPosition, n: number) =>
	players.filter(
		(p) => p.collegeCareer!.ctid === ctid && p.ratings[0]!.pos === pos,
	)[n]!;

const posOf = (players: Player[], pid: number) =>
	players.find((p) => p.pid === pid)!.ratings[0]!.pos as PlanPosition;

const settledWorld = (seed: number) =>
	withSeededStream(seed, (rng) => {
		const teams = createPrograms(
			rng,
			OLD_COACH_SEASON,
			bioInfo,
			PROGRAMS.slice(0, WORLD_PROGRAMS),
		);
		const players = teams.flatMap((team) =>
			PLAN_POSITIONS.flatMap((pos) =>
				Array.from({ length: POSITION_PLAN[pos] }, () => {
					const seasons = 1 + Math.floor(3 * rng());
					const ovr = Math.round(realGauss(BASE_OVR + 5 * seasons, 8, rng));
					return rng() < KEPT_AFTER_DEPARTURES
						? [player(team.ctid, pos, [ovr, seasons])]
						: [];
				}).flat(),
			),
		);
		return { teams, players };
	});

const afterMoves = (players: Player[], moves: TransferMove[]) => {
	const to = new Map(moves.map((move) => [move.pid, move.toCtid]));
	return players.map((p) =>
		to.has(p.pid)
			? { ...p, collegeCareer: { ...p.collegeCareer!, ctid: to.get(p.pid)! } }
			: p,
	);
};

beforeAll(async () => {
	resetG();
	bioInfo = await loadNames();
});

test("a blocked backup moves to a program where he would start", () => {
	const players = [
		...squad(0, {
			QB: [
				[70, 0],
				[60, 2],
			],
		}),
		...squad(1, { QB: [[40], [40]] }),
	];
	const moves = choose(players, teamsOf([50, 50]), { blockedRate: 1 });
	assert.deepStrictEqual(moves, [
		{
			pid: nth(players, 0, "QB", 1).pid,
			fromCtid: 0,
			toCtid: 1,
			reason: "blocked",
		},
	]);
});

test("a backup whose starter leaves before him stays", () => {
	const players = [
		...squad(0, {
			QB: [
				[80, 3],
				[60, 3],
			],
		}),
		...squad(1, { QB: [[50]] }),
		...squad(2, { QB: [[40], [40]] }),
	];
	const moves = choose(players, teamsOf([10, 90, 5]), {
		blockedRate: 1,
		upRate: 1,
		starShare: 0.2,
	});
	assert.deepStrictEqual(moves, [
		{
			pid: nth(players, 0, "QB", 0).pid,
			fromCtid: 0,
			toCtid: 1,
			reason: "up",
		},
	]);
});

test("a backup with a younger starter ahead of him stays", () => {
	const players = [
		...squad(0, {
			QB: [
				[70, 2],
				[60, 0],
			],
		}),
		...squad(1, { QB: [[40], [40]] }),
	];
	const moves = choose(players, teamsOf([50, 50]), { blockedRate: 1 });
	assert.deepStrictEqual(moves, []);
});

test("a star at a low prestige program moves to a higher one and never to a lower one", () => {
	const players = [
		...squad(0, { QB: [[80, 0], [40]] }),
		...squad(1, { QB: [[50], [50]] }),
		...squad(2, { QB: [[40], [40]] }),
	];
	const star = nth(players, 0, "QB", 0).pid;
	for (let seed = 1; seed <= MANY_SEEDS; seed++) {
		const moves = choose(
			players,
			teamsOf([20, 90, 5]),
			{
				upRate: 1,
				starShare: 0.2,
			},
			seed,
		);
		assert.deepStrictEqual(moves, [
			{ pid: star, fromCtid: 0, toCtid: 1, reason: "up" },
		]);
	}
});

test("a star at the best program has nowhere to go up to", () => {
	const players = [
		...squad(0, { QB: [[80, 0], [40]] }),
		...squad(1, { QB: [[40], [40]] }),
	];
	const moves = choose(players, teamsOf([90, 20]), {
		upRate: 1,
		starShare: 0.2,
	});
	assert.deepStrictEqual(moves, []);
});

test("a player who already transferred can move again", () => {
	const earlier = [{ season: SEASON, fromCtid: 5, toCtid: 0 }];
	const backup = player(0, "QB", [60, 2], { transfers: earlier });
	const players = [
		...squad(0, { QB: [[70, 0]] }).filter((p) => p.ratings[0]!.pos !== "QB"),
		player(0, "QB", [70, 0]),
		backup,
		...squad(1, { QB: [[40], [40]] }),
	];
	const moves = choose(players, teamsOf([50, 50]), { blockedRate: 1 });
	assert.deepStrictEqual(
		moves.map((move) => move.pid),
		[backup.pid],
	);
});

test("with a new coach and the rate at one, every player who would start elsewhere leaves within the caps", () => {
	const [team0, team1] = teamsOf([50, 50]);
	const players = [...squad(0, everyone(BASE_OVR)), ...squad(1, usualAt(30))];
	const moves = choose(players, [newCoach(team0!), team1!], { coachRate: 1 });
	assert.isTrue(moves.every((m) => m.reason === "coach" && m.fromCtid === 0));
	for (const pos of PLAN_POSITIONS) {
		const arrived = moves.filter((m) => posOf(players, m.pid) === pos).length;
		const held = usual(pos).length;
		const room = POSITION_PLAN[pos] - held;
		const expected = Math.min(Math.ceil(STARTERS[pos] / 2), room);
		assert.strictEqual(arrived, expected, pos);
	}
	assert.isAbove(moves.length, 0);
});

test("with no program under a new coach nobody leaves for that reason", () => {
	const { teams, players } = settledWorld(SEEDS[0]!);
	const moves = choose(players, teams, {
		blockedRate: 1,
		upRate: 1,
		coachRate: 1,
	});
	assert.isAbove(moves.length, 0);
	assert.isFalse(moves.some((move) => move.reason === "coach"));
});

test("a program at the smallest roster that fields a team loses nobody", () => {
	const players = [
		...squad(0, { ...startersOnly(BASE_OVR), QB: [[80, 0]] }),
		...squad(1, { QB: [[40], [40]] }),
	];
	assert.strictEqual(
		players.filter((p) => p.collegeCareer!.ctid === 0).length,
		MIN_ROSTER,
	);
	const moves = choose(players, teamsOf([10, 90]), {
		upRate: 1,
		coachRate: 1,
		starShare: 0.2,
	});
	assert.deepStrictEqual(moves, []);
});

test("a program that cannot field a team neither loses nor gains a player", () => {
	const short = {
		...startersOnly(BASE_OVR),
		QB: [[80, 0]] as Entry[],
		K: [],
		P: [],
	};
	const players = [...squad(0, short), ...squad(1, { QB: [[40], [40]] })];
	const [team0, team1] = teamsOf([10, 90]);
	assert.isBelow(
		players.filter((p) => p.collegeCareer!.ctid === 0).length,
		MIN_ROSTER,
	);
	const moves = choose(players, [team0!, team1!], {
		upRate: 1,
		coachRate: 1,
		starShare: 0.2,
	});
	assert.deepStrictEqual(moves, []);
	const toShort = choose(players, [team1!, team0!], {
		upRate: 1,
		starShare: 0.2,
	});
	assert.deepStrictEqual(toShort, []);
});

test("a watch flag, a note or a report on the row does not keep a player from moving", () => {
	const backup = player(0, "QB", [60, 2]);
	const flagged = Object.assign(backup, {
		watch: 1,
		note: "keep an eye on him",
	});
	const players = [
		...squad(0, { QB: [[70, 0]] }).filter((p) => p.ratings[0]!.pos !== "QB"),
		player(0, "QB", [70, 0]),
		flagged,
		...squad(1, { QB: [[40], [40]] }),
	];
	const moves = choose(players, teamsOf([50, 50]), { blockedRate: 1 });
	assert.deepStrictEqual(
		moves.map((move) => move.pid),
		[flagged.pid],
	);
});

test("no program ends below a roster that fields a team and none takes more than its cap at a position", () => {
	for (const seed of SEEDS) {
		const { teams, players } = settledWorld(seed);
		const moves = choose(players, teams, { ...TRANSFER_RULES });
		const after = afterMoves(players, moves);
		for (const team of teams) {
			const roster = after.filter((p) => p.collegeCareer!.ctid === team.ctid);
			assert.isAtLeast(roster.length, MIN_ROSTER);
			for (const pos of PLAN_POSITIONS) {
				const arrivals = moves.filter(
					(m) => m.toCtid === team.ctid && posOf(players, m.pid) === pos,
				);
				assert.isAtMost(arrivals.length, Math.ceil(STARTERS[pos] / 2));
			}
		}
	}
});

test("a player who moves starts at his new program", () => {
	for (const seed of SEEDS) {
		const { teams, players } = settledWorld(seed);
		const moves = choose(players, teams, { ...TRANSFER_RULES });
		const after = afterMoves(players, moves);
		for (const move of moves) {
			const roster = after
				.filter((p) => p.collegeCareer!.ctid === move.toCtid)
				.map(toRosterPlayer);
			const pos = posOf(players, move.pid);
			const starters = setDepth(roster)[pos].slice(0, STARTERS[pos]);
			assert.include(starters, move.pid);
		}
	}
});

test("a move names the program the player left and nobody moves twice in one offseason", () => {
	const { teams, players } = settledWorld(SEEDS[0]!);
	const moves = choose(players, teams, { ...TRANSFER_RULES });
	const from = new Map(players.map((p) => [p.pid, p.collegeCareer!.ctid]));
	assert.isTrue(moves.every((m) => from.get(m.pid) === m.fromCtid));
	assert.isTrue(moves.every((m) => m.fromCtid !== m.toCtid));
	assert.strictEqual(new Set(moves.map((m) => m.pid)).size, moves.length);
});

test("the same seed gives the same moves and another seed gives different ones", () => {
	const { teams, players } = settledWorld(SEEDS[0]!);
	const first = choose(players, teams, { ...TRANSFER_RULES }, 1);
	assert.deepStrictEqual(
		choose(players, teams, { ...TRANSFER_RULES }, 1),
		first,
	);
	assert.notDeepEqual(choose(players, teams, { ...TRANSFER_RULES }, 2), first);
});

test("between 9 and 16 percent of the players of a settled world move in one offseason", () => {
	for (const seed of SEEDS) {
		const { teams, players } = settledWorld(seed);
		const withCoaches = teams.map((team, i) =>
			i % NEW_COACH_EVERY === 0 ? newCoach(team) : team,
		);
		const moves = withSeededStream(seed, (rng) =>
			chooseTransfers(rng, players, withCoaches, SEASON),
		);
		const share = moves.length / players.length;
		assert.isAtLeast(share, MIN_SHARE, `seed ${seed}`);
		assert.isAtMost(share, MAX_SHARE, `seed ${seed}`);
	}
});
