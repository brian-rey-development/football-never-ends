import { makeSeededRandom } from "@fne/kernel";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { genLeagueTwoTeams, initGameSim } from "../engine/gameSimTestUtils.ts";
import { deriveMatch } from "../../ui/util/matchCenter/index.ts";
import { playKind } from "../../ui/util/matchCenter/plays.ts";
import type {
	MatchEvent,
	MatchState,
	Pair,
	Segment,
} from "../../ui/util/matchCenter/types.ts";

const GAMES = 4;
const INFO = { numPeriods: 4, quarterLength: 15, spread: 0 };
const TIMEOUT_MS = 120_000;
const SEED = 20261203;
const originalRandom = Math.random;

type TeamStat = Record<string, number>;
type Game = { events: MatchEvent[]; stats: Pair<TeamStat>; match: MatchState };

const simulate = async (): Promise<Game> => {
	await genLeagueTwoTeams();
	const result = (await initGameSim(true)).run();
	const events = result.playByPlay as MatchEvent[];
	const stats = result.team.map((t) => t.stat as TeamStat) as Pair<TeamStat>;
	return { events, stats, match: deriveMatch(events, INFO) };
};

const games: Game[] = [];

beforeAll(async () => {
	Math.random = makeSeededRandom(SEED);
	for (let i = 0; i < GAMES; i++) {
		games.push(await simulate());
	}
}, TIMEOUT_MS);

afterAll(() => {
	Math.random = originalRandom;
});

const forEachTeam = (check: (game: Game, t: 0 | 1) => void) => {
	for (const game of games) {
		check(game, 0);
		check(game, 1);
	}
};

const kneelYards = ({ match }: Game, t: 0 | 1) =>
	match.plays
		.filter((p) => p.t === t && p.kind === "kneel")
		.reduce((a, p) => a + p.yards, 0);

describe("deriveMatch on simulated games", () => {
	test("final win probability matches the result", () => {
		for (const { match, stats } of games) {
			const end = match.winSeries.at(-1)!.wp;
			const diff = stats[0].pts! - stats[1].pts!;
			expect(end).toBe(diff === 0 ? 0.5 : diff > 0 ? 1 : 0);
		}
	});

	test("net passing yards match the box score", () => {
		forEachTeam((game, t) => {
			const box = game.stats[t];
			expect(game.match.teams[t].passYards).toBe(box.pssYds! - box.pssSkYds!);
		});
	});

	test("rushing yards match the box score once kneels are added", () => {
		forEachTeam((game, t) => {
			const derived = game.match.teams[t].rushYards + kneelYards(game, t);
			expect(derived).toBe(game.stats[t].rusYds);
		});
	});

	test("pass attempts match the box score", () => {
		forEachTeam((game, t) => {
			const passes = game.match.plays.filter(
				(p) => p.t === t && p.kind === "pass",
			);
			expect(passes.length).toBe(game.stats[t].pss);
		});
	});

	test("touchdown drives match offensive touchdowns", () => {
		forEachTeam((game, t) => {
			const tdDrives = game.match.drives.filter(
				(d) => d.t === t && d.result === "Touchdown",
			).length;
			expect(tdDrives).toBe(game.stats[t].pssTD! + game.stats[t].rusTD!);
		});
	});

	test("every drive of a finished game has a result and stays on the field", () => {
		for (const { match } of games) {
			for (const drive of match.drives) {
				expect(drive.result).not.toBe("In progress");
				expect(drive.start).toBeGreaterThanOrEqual(0);
				expect(drive.end).toBeLessThanOrEqual(100);
			}
		}
	});

	test("win probability stays inside zero and one", () => {
		for (const { match } of games) {
			for (const point of match.winSeries) {
				expect(point.wp).toBeGreaterThanOrEqual(0);
				expect(point.wp).toBeLessThanOrEqual(1);
			}
		}
	});

	test("a game cut mid-way derives without a final point", () => {
		const { events } = games[0]!;
		const cut = events.findIndex(
			(e, i) =>
				i > events.length / 2 &&
				e.type === "clock" &&
				e.awaitingKickoff === undefined &&
				!e.awaitingAfterTouchdown,
		);
		const half = deriveMatch(events.slice(0, cut + 1), INFO);
		expect(half.winSeries.at(-1)!.playId).toBeDefined();
		expect(half.drives.at(-1)!.result).toBe("In progress");
	});

	test("every designed run has a lane and the lanes add up to the runs", () => {
		forEachTeam(({ match }, t) => {
			const runs = match.plays.filter((p) => p.t === t && p.kind === "run");
			const inLanes = match.lanes[t].reduce((a, l) => a + l.att, 0);
			expect(inLanes).toBe(runs.length);
		});
	});

	test("every pass and run snap carries its personnel", () => {
		forEachTeam(({ match }, t) => {
			const snaps = match.plays.filter(
				(p) => p.t === t && (p.kind === "pass" || p.kind === "run"),
			);
			const counted = match.personnel[t].reduce((a, k) => a + k.count, 0);
			expect(snaps.every((p) => p.personnel !== undefined)).toBe(true);
			expect(counted).toBeGreaterThanOrEqual(snaps.length);
		});
	});
});

describe("playKind", () => {
	const segmentWith = (types: string[]) =>
		({
			snap: {
				type: "clock",
				t: 0,
				down: 4,
				toGo: 6,
				scrimmage: 86,
				quarter: 2,
				clock: 8,
				awaitingKickoff: undefined,
				awaitingAfterTouchdown: false,
			},
			events: types.map((type) => ({ type })),
			scoreBefore: [0, 0],
			points: [0, 0],
			timeouts: [3, 3],
			offenseStats: new Map(),
			closed: true,
		}) as unknown as Segment;

	test("a field goal try stopped by a pre-snap penalty is a penalty", () => {
		expect(playKind(segmentWith(["fieldGoalAttempt", "penalty"]))).toBe(
			"penalty",
		);
	});

	test("a kicked field goal is a field goal", () => {
		expect(playKind(segmentWith(["fieldGoalAttempt", "fieldGoal"]))).toBe(
			"fieldGoal",
		);
	});
});
