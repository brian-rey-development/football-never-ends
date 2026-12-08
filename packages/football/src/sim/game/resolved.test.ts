import { makeSeededRandom } from "@fne/kernel";
import { expect, test } from "vitest";
import { GameSim, type PlayObserver } from "./GameSim.ts";
import type { PlayResolver, SnapResult } from "./resolver.ts";
import { makeTeams, TEST_SETTINGS } from "./testing/fixtures.ts";

const SEED = 20250906;
const GAMES = 20;

const playGame = (
	seed: number,
	resolver: PlayResolver,
	onPlay?: PlayObserver,
) =>
	new GameSim({
		gid: 1,
		teams: makeTeams(),
		doPlayByPlay: true,
		homeCourtFactor: 1,
		neutralSite: false,
		allStarGame: false,
		baseInjuryRate: 0,
		settings: TEST_SETTINGS,
		rng: makeSeededRandom(seed),
		resolver,
		onPlay,
	}).run();

const sevenYards: PlayResolver = ({ offense }) => ({
	kind: "run",
	carrier: offense.RB![0]!,
	yds: 7,
	lane: "middle",
	scramble: false,
	tacklers: [],
	outOfBounds: false,
	blocks: new Map(),
});

// Runs are always seven yards, so only the passes differ between these games
const onPasses =
	(pass: PlayResolver): PlayResolver =>
	(input) =>
		input.playType === "pass" ? pass(input) : sevenYards(input);

const total = (game: ReturnType<typeof playGame>, stat: string) =>
	game.team.reduce((sum, t) => sum + (t.stat[stat] as number), 0);

const eventsOf = (game: ReturnType<typeof playGame>, type: string) =>
	game.playByPlay!.filter((e) => e.type === type);

test("books what the resolver returns", () => {
	const runs = eventsOf(playGame(SEED, sevenYards), "run");
	expect(runs.length).toBeGreaterThan(30);
	for (const e of runs) {
		expect((e as { yds: number }).yds).toBeLessThanOrEqual(7);
	}
});

test("a two point try asks the resolver from the 2", () => {
	const seen: number[] = [];
	const spy: PlayResolver = (input) => (
		seen.push(input.field.scrimmage),
		sevenYards(input)
	);
	for (let seed = 1; seed <= GAMES; seed++) {
		playGame(seed, spy);
	}
	expect(seen).toContain(98);
});

test("a carrier who goes out of bounds stops the clock without a draw", () => {
	const out: PlayResolver = (input) =>
		({ ...sevenYards(input), outOfBounds: true }) as SnapResult;
	const stopped: boolean[] = [];
	playGame(SEED, out, ({ playType, clockStopped }) => {
		if (playType === "run") {
			stopped.push(clockStopped);
		}
	});
	expect(stopped.length).toBeGreaterThan(30);
	expect(stopped).not.toContain(false);
});

test("a completion credits the passer, the receiver and the tackler", () => {
	const receivers = new Set<string>();
	const game = playGame(
		SEED,
		onPasses(
			({ offense, defense }) => (
				receivers.add(offense.WR![0]!.name),
				{
					kind: "complete",
					qb: offense.QB![0]!,
					target: offense.WR![0]!,
					defender: defense.CB![0]!,
					airYds: 6,
					loc: "left",
					yds: 9,
					tacklers: [defense.CB![0]!],
					outOfBounds: false,
					blocks: new Map(),
				}
			),
		),
	);
	const catches = eventsOf(game, "passComplete") as {
		names: string[];
		yds: number;
	}[];
	for (const e of catches) {
		expect(receivers).toContain(e.names[1]);
		expect(e.yds).toBeLessThanOrEqual(9);
	}
	expect(total(game, "pssCmp")).toBeGreaterThan(20);
	expect(total(game, "rec")).toBe(total(game, "pssCmp"));
	expect(total(game, "recYds")).toBe(total(game, "pssYds"));
	expect(total(game, "tgt")).toBe(total(game, "pss"));
	expect(total(game, "defTckSolo")).toBeGreaterThan(0);
});

test("a throwaway is an incompletion with nobody targeted", () => {
	const game = playGame(
		SEED,
		onPasses(({ offense }) => ({
			kind: "throwaway",
			qb: offense.QB![0]!,
			loc: "right",
			blocks: new Map(),
		})),
	);
	expect(total(game, "pss")).toBeGreaterThan(20);
	expect(total(game, "tgt")).toBe(0);
	for (const e of eventsOf(game, "passIncomplete")) {
		expect((e as { names: string[] }).names).toHaveLength(1);
	}
});

test("a sack goes to the rusher the field names", () => {
	const named = new Set<string>();
	const game = playGame(
		SEED,
		onPasses(({ offense, defense }) => {
			named.add(defense.DL![0]!.name);
			return {
				kind: "sack",
				qb: offense.QB![0]!,
				sacker: defense.DL![0]!,
				beaten: offense.OL![0]!,
				yds: -6,
				blocks: new Map([[offense.OL![0]!, { won: false }]]),
			};
		}),
	);
	const sacks = eventsOf(game, "sack") as { names: string[] }[];
	expect(sacks.length).toBeGreaterThan(10);
	for (const e of sacks) {
		expect(named).toContain(e.names[1]);
	}
	expect(total(game, "defSk")).toBe(total(game, "pssSk"));
});

test("a pick in the end zone is a touchback", () => {
	const game = playGame(
		SEED,
		onPasses(({ offense, defense, field }) => ({
			kind: "interception",
			qb: offense.QB![0]!,
			target: offense.WR![0]!,
			defender: defense.S![0]!,
			airYds: 100 - field.scrimmage + 3,
			loc: "middle",
			returnYds: 0,
			tacklers: [],
			outOfBounds: false,
			blocks: new Map(),
		})),
	);
	const returns = eventsOf(game, "interceptionReturn") as {
		touchback: boolean;
	}[];
	expect(returns.length).toBeGreaterThan(5);
	expect(returns.every((e) => e.touchback)).toBe(true);
});

test("an incompletion credits the defender only when the ball was defended", () => {
	const broken = (defended: boolean) =>
		playGame(
			SEED,
			onPasses(({ offense, defense }) => ({
				kind: "incomplete",
				qb: offense.QB![0]!,
				target: offense.WR![0]!,
				defender: defense.CB![0]!,
				airYds: 12,
				loc: "left",
				defended,
				blocks: new Map(),
			})),
		);
	expect(total(broken(true), "defPssDef")).toBeGreaterThan(10);
	expect(total(broken(false), "defPssDef")).toBe(0);
});
