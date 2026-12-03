import { afterAll, assert, beforeAll, test } from "vitest";
import type { CollegeWeek } from "@fne/college";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending, discardPending } from "../io/db.ts";
import {
	type SeasonSim,
	type WeekResult,
	foldWeek,
	decodeWeek,
	encodeWeek,
	foldStats,
	pidsWithStats,
	type GameResult,
} from "@fne/college";
import {
	loadSeasonInput,
	openSeason,
	type SeasonInput,
	simulateSeason,
} from "./season.ts";
import { buildWorld } from "./world.ts";
const LID = 7815;
const SEASON = 2026;
const LEAGUE_SEED = 815;
const SEEDS = PROGRAMS.slice(0, 8);
const BIG_WEEK_GAMES = 65;
const PID_SHIFT = 100000;
const SIZE_LIMIT = 400_000;
const BYTE_LIMIT = 255;
const DICTIONARY_LIMIT = 256;

let sim: SeasonSim;
let input: SeasonInput;

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	input = await loadSeasonInput(SEASON);
	sim = simulateSeason(input);
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

const aGame = (overrides: Partial<GameResult> = {}): GameResult => ({
	home: 1,
	away: 2,
	score: [21, 17],
	lines: [{ pid: 10, ctid: 1, stats: { pssYds: 250, sk: 0.5 } }],
	injured: [10],
	...overrides,
});

const weekOf = (
	games: GameResult[],
	scheduled: WeekResult["scheduled"] = games.map((game) => ({
		week: 1,
		home: game.home,
		away: game.away,
		conference: true,
	})),
): WeekResult => ({ week: 1, scheduled, games, injuries: [], active: [] });

const roundTrip = (week: WeekResult) => decodeWeek(encodeWeek(SEASON, week));

const shifted = (week: WeekResult, copy: number): WeekResult => ({
	...week,
	games: week.games.map((game) => ({
		...game,
		lines: game.lines.map((line) => ({
			...line,
			pid: line.pid + copy * PID_SHIFT,
		})),
		injured: game.injured.map((pid) => pid + copy * PID_SHIFT),
	})),
});

const sizeOf = (record: CollegeWeek) =>
	Object.values(record).reduce<number>(
		(total, part) =>
			total +
			(ArrayBuffer.isView(part)
				? part.byteLength
				: JSON.stringify(part).length),
		0,
	);

test("every week of a real season survives the round trip exactly", () => {
	assert.isAbove(sim.weeks.length, 0);
	for (const week of sim.weeks) {
		assert.deepStrictEqual(roundTrip(week), week);
	}
});

test("a real season produces injuries so the injury parts are exercised", () => {
	assert.isAbove(sim.injuries.length, 0);
});

test("a neutral site game with a label keeps both", () => {
	const week = weekOf(
		[aGame()],
		[
			{
				week: 1,
				home: 1,
				away: 2,
				conference: false,
				neutral: true,
				label: "Bowl",
			},
		],
	);
	assert.deepStrictEqual(roundTrip(week), week);
});

test("a game that says it is not neutral keeps the false", () => {
	const week = weekOf(
		[aGame()],
		[{ week: 1, home: 1, away: 2, conference: true, neutral: false }],
	);
	const decoded = roundTrip(week);
	assert.deepStrictEqual(decoded, week);
	assert.strictEqual(decoded.scheduled[0]!.neutral, false);
});

test("a game without neutral or label stays without them", () => {
	const decoded = roundTrip(weekOf([aGame()]));
	assert.notProperty(decoded.scheduled[0]!, "neutral");
	assert.notProperty(decoded.scheduled[0]!, "label");
});

test("half sacks and negative values keep their value", () => {
	const week = weekOf([
		aGame({
			lines: [{ pid: 10, ctid: 1, stats: { sk: 0.5, rusYds: -3, qbRec: 1.5 } }],
		}),
	]);
	assert.deepStrictEqual(roundTrip(week), week);
});

test("a line without stats, a game without lines and an empty label survive", () => {
	const week = weekOf(
		[
			aGame({ lines: [{ pid: 4, ctid: 1, stats: {} }], injured: [] }),
			aGame({ lines: [] }),
		],
		[
			{ week: 1, home: 1, away: 2, conference: true, label: "" },
			{ week: 1, home: 1, away: 2, conference: true },
		],
	);
	assert.deepStrictEqual(roundTrip(week), week);
});

test("injuries keep their rating loss when they have one", () => {
	const week: WeekResult = {
		...weekOf([aGame()]),
		injuries: [
			{
				pid: 10,
				type: "Torn ACL",
				gamesRemaining: 9,
				week: 1,
				ratingLoss: { spd: 3, endu: 4, thp: 5 },
			},
			{ pid: 11, type: "Sprain", gamesRemaining: 1, week: 1 },
		],
		active: [{ pid: 12, type: "Fracture", gamesRemaining: 4 }],
	};
	const decoded = roundTrip(week);
	assert.deepStrictEqual(decoded, week);
	assert.notProperty(decoded.injuries[1]!, "ratingLoss");
});

test("an empty week round trips", () => {
	const week = weekOf([]);
	assert.deepStrictEqual(roundTrip(week), week);
});

test("a record carries its season, week and version", () => {
	const record = encodeWeek(SEASON, weekOf([]));
	assert.strictEqual(record.season, SEASON);
	assert.strictEqual(record.week, 1);
	assert.strictEqual(record.version, 1);
});

test("a week of 65 games is under 400 KB", () => {
	const base = sim.weeks[0]!;
	const copies = Array.from({ length: BIG_WEEK_GAMES }, (_, i) =>
		shifted(
			{
				...base,
				games: [base.games[i % base.games.length]!],
				scheduled: [base.scheduled[i % base.games.length]!],
			},
			i,
		),
	);
	const week: WeekResult = {
		...base,
		scheduled: copies.flatMap((copy) => copy.scheduled),
		games: copies.flatMap((copy) => copy.games),
	};
	assert.lengthOf(week.games, BIG_WEEK_GAMES);
	const record = encodeWeek(SEASON, week);
	assert.deepStrictEqual(decodeWeek(record), week);
	const size = sizeOf(record);
	assert.isBelow(size, SIZE_LIMIT);
});

test("a score above 255 throws instead of wrapping", () => {
	assert.throws(() =>
		encodeWeek(SEASON, weekOf([aGame({ score: [BYTE_LIMIT + 1, 3] })])),
	);
	assert.throws(() =>
		encodeWeek(SEASON, weekOf([aGame({ score: [3, BYTE_LIMIT + 1] })])),
	);
	assert.doesNotThrow(() =>
		encodeWeek(SEASON, weekOf([aGame({ score: [BYTE_LIMIT, 0] })])),
	);
});

test("a ctid above 255 throws in a game and in a line", () => {
	assert.throws(() =>
		encodeWeek(SEASON, weekOf([aGame({ home: BYTE_LIMIT + 1 })])),
	);
	assert.throws(() =>
		encodeWeek(
			SEASON,
			weekOf([aGame({ lines: [{ pid: 1, ctid: BYTE_LIMIT + 1, stats: {} }] })]),
		),
	);
});

test("more than 256 distinct stat keys or labels throws", () => {
	const manyKeys = Object.fromEntries(
		Array.from({ length: DICTIONARY_LIMIT + 1 }, (_, i) => [`k${i}`, 1]),
	);
	assert.throws(() =>
		encodeWeek(
			SEASON,
			weekOf([aGame({ lines: [{ pid: 1, ctid: 1, stats: manyKeys }] })]),
		),
	);
	const games = Array.from({ length: DICTIONARY_LIMIT + 1 }, () => aGame());
	const scheduled = games.map((game, i) => ({
		week: 1,
		home: game.home,
		away: game.away,
		conference: true,
		label: `L${i}`,
	}));
	assert.throws(() => encodeWeek(SEASON, weekOf(games, scheduled)));
});

test("values that 32 bits cannot hold, like expected points, round trip exactly", () => {
	const week = weekOf([
		aGame({
			lines: [
				{ pid: 1, ctid: 1, stats: { min: 27.99205506391346, tgtEpa: -0.55 } },
			],
		}),
	]);
	assert.deepStrictEqual(roundTrip(week), week);
});

test("a week decoded from a record encodes back to that record, for its season only", () => {
	const record = encodeWeek(SEASON, sim.weeks[3]!);
	const decoded = decodeWeek(record);
	assert.strictEqual(encodeWeek(SEASON, decoded), record);
	assert.deepStrictEqual(encodeWeek(SEASON, sim.weeks[3]!), record);
	const other = encodeWeek(SEASON + 1, decoded);
	assert.notStrictEqual(other, record);
	assert.strictEqual(other.season, SEASON + 1);
	assert.deepStrictEqual({ ...other, season: SEASON }, record);
});

test("a week built from a decoded one is encoded as it is and not as its source", () => {
	const decoded = decodeWeek(encodeWeek(SEASON, sim.weeks[3]!));
	const copy = { ...decoded, games: decoded.games.slice(1) };
	copy.scheduled = copy.scheduled.slice(1);
	const record = encodeWeek(SEASON, copy);
	assert.lengthOf(record.home, decoded.games.length - 1);
});

test("a week folded from its record gives the totals of folding its lines, in the same order", () => {
	const fromLines = openSeason(input);
	const fromRecords = openSeason(input);
	for (const week of sim.weeks) {
		foldWeek(fromLines, week);
		foldWeek(fromRecords, decodeWeek(encodeWeek(SEASON, week)));
	}
	assert.isAbove(fromLines.sim.totals.size, 0);
	assert.deepStrictEqual(
		[...fromRecords.sim.totals],
		[...fromLines.sim.totals],
	);
});

test("a decoded week builds its lines when they are asked for and not before", () => {
	const week = sim.weeks[2]!;
	const decoded = decodeWeek(encodeWeek(SEASON, week));
	assert.deepStrictEqual(
		decoded.games.map((game) => game.lines),
		week.games.map((game) => game.lines),
	);
});

test("the stats of a record are visited line by line in the order they were stored", () => {
	const week = weekOf([
		aGame({ lines: [{ pid: 7, ctid: 1, stats: { pssYds: 90, sk: 0.5 } }] }),
		aGame({
			lines: [
				{ pid: 8, ctid: 1, stats: {} },
				{ pid: 9, ctid: 2, stats: { rusYds: -4 } },
			],
		}),
	]);
	const seen: [number, string, number][] = [];
	foldStats(
		encodeWeek(SEASON, week),
		(pid) => pid,
		(pid, key, value) => seen.push([pid, key, value]),
	);
	assert.deepStrictEqual(seen, [
		[7, "pssYds", 90],
		[7, "sk", 0.5],
		[9, "rusYds", -4],
	]);
});

test("the players with a stat of a group are found for each group", () => {
	const week = weekOf([
		aGame({
			lines: [
				{ pid: 1, ctid: 1, stats: { pssYds: 90, rec: 2 } },
				{ pid: 2, ctid: 1, stats: { rec: 1 } },
				{ pid: 3, ctid: 1, stats: { sk: 1 } },
			],
		}),
	]);
	const [passing, catching, none] = pidsWithStats(encodeWeek(SEASON, week), [
		["pssYds"],
		["rec", "recYds"],
		["defInt"],
	]);
	assert.sameMembers([...passing!], [1]);
	assert.sameMembers([...catching!], [1, 2]);
	assert.strictEqual(none!.size, 0);
});
