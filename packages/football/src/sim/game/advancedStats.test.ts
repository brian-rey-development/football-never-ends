import { ADVANCED_RAW_STATS } from "../../stats/advancedStats.ts";
import { type GameSim } from "./GameSim.ts";
import { Play } from "./Play.ts";
import { pickPlayer } from "./lineup.ts";
import {
	creditOf,
	type PlayCredit,
	type SnapInput,
	type ValuedPlay,
} from "./valuation.ts";
import { makeSeededRandom } from "@fne/kernel";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { makeGame } from "./testing/game.ts";

// The tests below need a game with a nullified play, a fourth down and a conversion, which not every game has, so seeds are tried in order until one game has all three and an engine change that moves the random stream only moves the seed that is used
const MAX_SEEDS = 20;
const TEST_TIMEOUT_MS = 60 * 1000;
const PER_PLAY_TOLERANCE = 0.01;
const EPA_TOLERANCE = 0.05;
const DECIMALS = 2;

const originalRandom = Math.random;

type Credited = {
	nullified: boolean;
	conversion: boolean;
	credit: PlayCredit | undefined;
};

let sim: GameSim;
let events: { type: string; s?: string }[];
let credited: Credited[];
let valued: ValuedPlay[];

const playedGame = () => {
	const game = makeGame({ doPlayByPlay: true });
	const record: Credited[] = [];
	let lastSnap: SnapInput | undefined;
	const snap = game.valuer.snap.bind(game.valuer);
	const credit = game.valuer.credit.bind(game.valuer);
	game.valuer.snap = (input) => {
		lastSnap = input;
		return snap(input);
	};
	game.valuer.credit = (c) => {
		record.push({
			nullified: game.currentPlay.nullifiedByPenalty,
			conversion: !!lastSnap?.snap.awaitingAfterTouchdown,
			credit: c,
		});
		credit(c);
	};
	const plays: ValuedPlay[] = [];
	const recordValuedPlay = game.rules.recordValuedPlay;
	game.rules.recordValuedPlay = (play) => {
		if (play) {
			plays.push(play);
		}
		recordValuedPlay(play);
	};
	const result = game.run();
	return {
		game,
		record,
		plays,
		events: (result.playByPlay ?? []) as typeof events,
	};
};

type PlayedGame = ReturnType<typeof playedGame>;

const hasEveryCase = ({ game, record }: PlayedGame) =>
	record.some((c) => c.nullified) &&
	record.some((c) => c.conversion) &&
	game.team[0].stat.fd4 + game.team[1].stat.fd4 > 0;

const firstGameWithEveryCase = () => {
	for (let seed = 1; seed <= MAX_SEEDS; seed += 1) {
		Math.random = makeSeededRandom(seed);
		const played = playedGame();
		if (hasEveryCase(played)) {
			return played;
		}
	}
	throw new Error(
		`None of the seeds 1 to ${MAX_SEEDS} plays a game with a nullified play, a fourth down and a conversion`,
	);
};

const players = (t: 0 | 1) => sim.team[t].player;

const sumOver = (t: 0 | 1, key: string) =>
	players(t).reduce((total, p) => total + (p.stat[key] ?? 0), 0);

const playCount = () => valued.length;

const DOWNS = [1, 2, 3, 4] as const;
const MID_AIR_YARDS = 10;
const DEEP_AIR_YARDS = 20;
const DEPTHS: [string, (air: number) => boolean][] = [
	["pssSh", (air) => air < MID_AIR_YARDS],
	["pssMd", (air) => air >= MID_AIR_YARDS && air < DEEP_AIR_YARDS],
	["pssDp", (air) => air >= DEEP_AIR_YARDS],
];

const fgAttempts = (t: 0 | 1) => {
	const stat = sim.team[t].stat;
	return stat.fga0 + stat.fga20 + stat.fga30 + stat.fga40 + stat.fga50;
};

const trackedPasses = (t: 0 | 1) =>
	valued.flatMap((v) =>
		v.t === t && v.credit.kind === "dropback" && v.credit.pass
			? [{ ...v.credit.pass, epa: v.epa }]
			: [],
	);

describe("advanced stats", () => {
	beforeAll(() => {
		({
			game: sim,
			record: credited,
			plays: valued,
			events,
		} = firstGameWithEveryCase());
	}, TEST_TIMEOUT_MS);

	afterAll(() => {
		Math.random = originalRandom;
	});

	test("player sums match team totals", () => {
		const tolerance = PER_PLAY_TOLERANCE * playCount();
		for (const key of ADVANCED_RAW_STATS.filter((k) => k !== "advGp")) {
			for (const t of [0, 1] as const) {
				expect(
					Math.abs(sumOver(t, key) - sim.team[t].stat[key]),
					key,
				).toBeLessThanOrEqual(tolerance);
			}
		}
		expect(sim.team[0].stat.drb + sim.team[1].stat.drb).toBeGreaterThan(40);
	});

	test("team play EPA equals valued dropbacks and runs", () => {
		for (const t of [0, 1] as const) {
			const stat = sim.team[t].stat;
			const own = valued.filter((v) => v.t === t);
			const epa = own.reduce((total, v) => total + v.epa, 0);
			expect(own.length).toBe(stat.drb + stat.rusPly);
			expect(Math.abs(stat.drbEpa + stat.rusEpa - epa)).toBeLessThan(
				EPA_TOLERANCE,
			);
		}
	});

	test("tracked counters count exactly the valued passes", () => {
		for (const t of [0, 1] as const) {
			const passes = valued.flatMap((v) =>
				v.t === t && v.credit.kind === "dropback" && v.credit.pass
					? [v.credit.pass]
					: [],
			);
			const completions = passes.filter((pass) => pass.complete).length;
			const stat = sim.team[t].stat;
			expect(stat.pssTrk).toBe(passes.length);
			expect(stat.pssCmpTrk).toBe(completions);
			expect(stat.tgtTrk).toBe(passes.length);
			expect(stat.recTrk).toBe(completions);
		}
	});

	test("tracked field goals follow the attempts", () => {
		for (const t of [0, 1] as const) {
			const stat = sim.team[t].stat;
			const fga = stat.fga0 + stat.fga20 + stat.fga30 + stat.fga40 + stat.fga50;
			const fg = stat.fg0 + stat.fg20 + stat.fg30 + stat.fg40 + stat.fg50;
			expect(stat.fgaTrk).toBe(fga);
			expect(stat.fgTrk).toBe(fg);
		}
	});

	test("down counters split the valued plays by down", () => {
		for (const t of [0, 1] as const) {
			const stat = sim.team[t].stat;
			const own = valued.filter((v) => v.t === t);
			for (const down of DOWNS) {
				const onDown = own.filter((v) => v.snap.down === down);
				expect(stat[`dn${down}Ply`], `down ${down}`).toBe(onDown.length);
				expect(stat[`dn${down}Succ`], `down ${down}`).toBe(
					onDown.filter((v) => v.success).length,
				);
			}
		}
	});

	test("fourth downs count the plays run and the kicks", () => {
		for (const t of [0, 1] as const) {
			const stat = sim.team[t].stat;
			const went = valued.filter((v) => v.t === t && v.snap.down === 4);
			expect(stat.fd4Go).toBe(went.length);
			expect(stat.fd4 - stat.fd4Go).toBeGreaterThanOrEqual(stat.pnt);
			expect(stat.fd4 - stat.fd4Go).toBeLessThanOrEqual(
				stat.pnt + fgAttempts(t),
			);
		}
		expect(sim.team[0].stat.fd4 + sim.team[1].stat.fd4).toBeGreaterThan(0);
	});

	test("depth buckets split the tracked attempts by air yards", () => {
		for (const t of [0, 1] as const) {
			const stat = sim.team[t].stat;
			const passes = trackedPasses(t);
			for (const [prefix, inBucket] of DEPTHS) {
				const bucket = passes.filter((v) => inBucket(v.airYds));
				expect(stat[`${prefix}Trk`], prefix).toBe(bucket.length);
				expect(stat[`${prefix}Cmp`], prefix).toBe(
					bucket.filter((v) => v.complete).length,
				);
				const epa = bucket.reduce((total, v) => total + v.epa, 0);
				expect(Math.abs(stat[`${prefix}Epa`]! - epa), prefix).toBeLessThan(
					EPA_TOLERANCE,
				);
			}
			expect(stat.pssShTrk + stat.pssMdTrk + stat.pssDpTrk).toBe(stat.pssTrk);
		}
	});

	test("fourth-quarter dropbacks count from the fourth quarter on", () => {
		for (const t of [0, 1] as const) {
			const late = valued.filter(
				(v) => v.t === t && v.credit.kind === "dropback" && v.snap.quarter >= 4,
			);
			const stat = sim.team[t].stat;
			expect(stat.drbQ4).toBe(late.length);
			const epa = late.reduce((total, v) => total + v.epa, 0);
			expect(Math.abs(stat.drbQ4Epa - epa)).toBeLessThan(EPA_TOLERANCE);
		}
	});

	test("nullified plays credit nothing", () => {
		const nullified = credited.filter((c) => c.nullified);
		expect(nullified.length).toBeGreaterThan(0);
		expect(nullified.every((c) => c.credit === undefined)).toBe(true);
	});

	test("conversions credit nothing", () => {
		const conversions = credited.filter((c) => c.conversion);
		expect(conversions.length).toBeGreaterThan(0);
		expect(conversions.every((c) => c.credit === undefined)).toBe(true);
	});

	test("advanced stats never reach the play-by-play stream", () => {
		const keys = new Set<string>(ADVANCED_RAW_STATS);
		const leaked = events.filter(
			(e) => e.type === "stat" && e.s !== undefined && keys.has(e.s),
		);
		expect(leaked).toEqual([]);
	});

	test("floats are rounded to two decimals", () => {
		for (const key of ADVANCED_RAW_STATS) {
			const values = [
				sim.team[0].stat[key],
				sim.team[1].stat[key],
				...players(0).map((p) => p.stat[key]),
				...players(1).map((p) => p.stat[key]),
			] as number[];
			for (const v of values) {
				expect(Number(v.toFixed(DECIMALS)), key).toBe(v);
			}
		}
	});

	test("every player who played and both teams have one tracked game", () => {
		for (const t of [0, 1] as const) {
			expect(sim.team[t].stat.advGp).toBe(1);
			for (const p of players(t)) {
				expect(p.stat.advGp).toBe(p.stat.gp);
			}
		}
	});
});

describe("creditOf", () => {
	test("fumble after catch keeps the credit", () => {
		const game = makeGame();
		game.field.o = 0;
		game.field.d = 1;
		game.field.down = 1;
		game.field.toGo = 10;
		game.field.scrimmage = 40;
		game.currentPlay = new Play(game);
		game.updatePlayersOnField("pass");
		const qb = pickPlayer(game, game.field.o);
		const target = pickPlayer(game, game.field.o);
		const defender = pickPlayer(game, game.field.d);
		const play = game.currentPlay;
		play.addEvent({ type: "dropback", qb, pbw: new Map() });
		play.addEvent({ type: "pss", qb, target, defender, airYds: 8 });
		play.addEvent({ type: "pssCmp", qb, target, yds: 12 });
		play.addEvent({
			type: "fmb",
			pFumbled: target,
			pForced: defender,
			yds: 0,
		});
		play.addEvent({
			type: "fmbRec",
			pFumbled: target,
			pRecovered: defender,
			lost: true,
			yds: 0,
		});
		const credit = creditOf(play, false);
		expect(credit?.kind).toBe("dropback");
		expect(credit?.kind === "dropback" && credit.pass?.target).toBe(target);
		expect(credit?.kind === "dropback" && credit.pass?.complete).toBe(true);
	});
});
