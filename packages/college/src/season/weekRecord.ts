import type { CollegeWeek } from "../types.ts";
import type { GameResult, StatLine } from "./statLines.ts";
import type { ScheduledGame } from "../schedule/schedule.ts";
import type { WeekResult } from "./seasonTypes.ts";
const VERSION = 1;
const BYTE_MAX = 255;
const DICTIONARY_MAX = 256;
const GAME_MAX = 65535;

const CONFERENCE = 1;
const NEUTRAL_SET = 2;
const NEUTRAL_VALUE = 4;
const LABEL_SET = 8;

const fail = (what: string, value: unknown): never => {
	throw new Error(`College week cannot store ${what} ${String(value)}`);
};

const byteOf = (what: string, value: number) =>
	Number.isInteger(value) && value >= 0 && value <= BYTE_MAX
		? value
		: fail(what, value);

const dictionaryOf = (what: string, values: string[]) => {
	const entries = [...new Set(values)];
	return entries.length <= DICTIONARY_MAX
		? entries
		: fail(`more than ${DICTIONARY_MAX} distinct`, what);
};

const indexOf = (entries: string[]) =>
	new Map(entries.map((entry, i) => [entry, i]));

const assertAligned = (result: WeekResult) => {
	if (result.scheduled.length !== result.games.length) {
		fail("a week with unequal scheduled and played games", result.week);
	}
	if (result.games.length > GAME_MAX) {
		fail("games in one week", result.games.length);
	}
	result.scheduled.forEach((scheduled, i) => {
		const game = result.games[i]!;
		if (
			scheduled.week !== result.week ||
			scheduled.home !== game.home ||
			scheduled.away !== game.away
		) {
			fail("a scheduled game that differs from its result", i);
		}
	});
};

const flagsOf = (game: ScheduledGame) =>
	(game.conference ? CONFERENCE : 0) |
	(game.neutral === undefined ? 0 : NEUTRAL_SET) |
	(game.neutral ? NEUTRAL_VALUE : 0) |
	(game.label === undefined ? 0 : LABEL_SET);

const encodeGames = (result: WeekResult) => {
	const labels = dictionaryOf(
		"labels",
		result.scheduled.flatMap((game) =>
			game.label === undefined ? [] : [game.label],
		),
	);
	const labelIndex = indexOf(labels);
	const bytes = (read: (game: GameResult) => number, what: string) =>
		Uint8Array.from(result.games, (game) => byteOf(what, read(game)));
	return {
		home: bytes((game) => game.home, "a team id"),
		away: bytes((game) => game.away, "a team id"),
		homePts: bytes((game) => game.score[0], "a score"),
		awayPts: bytes((game) => game.score[1], "a score"),
		flags: Uint8Array.from(result.scheduled, flagsOf),
		labels,
		label: Uint8Array.from(result.scheduled, (game) =>
			game.label === undefined ? 0 : labelIndex.get(game.label)!,
		),
	};
};

const wideKeysOf = (lines: StatLine[]) =>
	new Set(
		lines.flatMap(({ stats }) =>
			Object.entries(stats)
				.filter(([, value]) => Math.fround(value) !== value)
				.map(([key]) => key),
		),
	);

const encodeLines = (result: WeekResult) => {
	const lines = result.games.flatMap((game) => game.lines);
	const keys = dictionaryOf(
		"stat keys",
		lines.flatMap((line) => Object.keys(line.stats)),
	);
	const keyIndex = indexOf(keys);
	const wide = wideKeysOf(lines);
	const entries = lines.flatMap((line) => Object.entries(line.stats));
	const valuesOf = (isWide: boolean) =>
		entries
			.filter(([key]) => wide.has(key) === isWide)
			.map(([, value]) => value);
	return {
		keys,
		keyWide: Uint8Array.from(keys, (key) => Number(wide.has(key))),
		gameLines: Uint16Array.from(result.games, (game) => game.lines.length),
		linePid: Int32Array.from(lines, (line) => line.pid),
		lineCtid: Uint8Array.from(lines, (line) => byteOf("a team id", line.ctid)),
		lineSize: Uint16Array.from(lines, (line) => Object.keys(line.stats).length),
		valueKey: Uint8Array.from(entries, ([key]) => keyIndex.get(key)!),
		valueValue: Float32Array.from(valuesOf(false)),
		valueWide: Float64Array.from(valuesOf(true)),
	};
};

const encodeInjured = (result: WeekResult) => {
	const injured = result.games.flatMap((game, gameIndex) =>
		game.injured.map((pid) => ({ pid, gameIndex })),
	);
	return {
		injuredPid: Int32Array.from(injured, ({ pid }) => pid),
		injuredGame: Uint16Array.from(injured, ({ gameIndex }) => gameIndex),
	};
};

// A week that came out of a record is read and never changed, so encoding it again would give that record back
const decodedFrom = new WeakMap<WeekResult, CollegeWeek>();

export const encodeWeek = (season: number, result: WeekResult): CollegeWeek => {
	const source = decodedFrom.get(result);
	if (source?.season === season) {
		return source;
	}
	assertAligned(result);
	return {
		season,
		week: result.week,
		version: VERSION,
		...encodeGames(result),
		...encodeLines(result),
		...encodeInjured(result),
		injuries: structuredClone(result.injuries),
		active: structuredClone(result.active),
	};
};

const decodeScheduled = (record: CollegeWeek, i: number): ScheduledGame => {
	const flags = record.flags[i]!;
	return {
		week: record.week,
		home: record.home[i]!,
		away: record.away[i]!,
		conference: (flags & CONFERENCE) !== 0,
		...((flags & NEUTRAL_SET) === 0
			? {}
			: { neutral: (flags & NEUTRAL_VALUE) !== 0 }),
		...((flags & LABEL_SET) === 0
			? {}
			: { label: record.labels[record.label[i]!]! }),
	};
};

const statReader = (record: CollegeWeek) => {
	let at = 0;
	let narrow = 0;
	let wide = 0;
	return (size: number) => {
		const stats: Record<string, number> = {};
		for (let i = 0; i < size; i++) {
			const key = record.valueKey[at++]!;
			stats[record.keys[key]!] = record.keyWide[key]
				? record.valueWide[wide++]!
				: record.valueValue[narrow++]!;
		}
		return stats;
	};
};

const decodeLines = (record: CollegeWeek): StatLine[][] => {
	const stats = statReader(record);
	let line = 0;
	return Array.from(record.gameLines, (count) =>
		Array.from({ length: count }, () => {
			const i = line++;
			return {
				pid: record.linePid[i]!,
				ctid: record.lineCtid[i]!,
				stats: stats(record.lineSize[i]!),
			};
		}),
	);
};

const groupInjured = (record: CollegeWeek) => {
	const groups: number[][] = Array.from(
		{ length: record.home.length },
		() => [],
	);
	record.injuredPid.forEach((pid, i) =>
		groups[record.injuredGame[i]!]!.push(pid),
	);
	return groups;
};

// The lines are only built for a caller that asks, since a week that is folded into totals never needs them
const gameOf = (
	record: CollegeWeek,
	i: number,
	injured: number[][],
	linesAt: (game: number) => StatLine[],
): GameResult => ({
	home: record.home[i]!,
	away: record.away[i]!,
	score: [record.homePts[i]!, record.awayPts[i]!],
	get lines() {
		return linesAt(i);
	},
	injured: injured[i]!,
});

export const decodeWeek = (record: CollegeWeek): WeekResult => {
	let lines: StatLine[][] | undefined;
	const linesAt = (game: number) => (lines ??= decodeLines(record))[game]!;
	const injured = groupInjured(record);
	const result: WeekResult = {
		week: record.week,
		scheduled: Array.from(record.home, (_, i) => decodeScheduled(record, i)),
		games: Array.from(record.home, (_, i) =>
			gameOf(record, i, injured, linesAt),
		),
		injuries: structuredClone(record.injuries),
		active: structuredClone(record.active),
	};
	decodedFrom.set(result, record);
	return result;
};

// The record a week was read from, when it was read from one
export const recordOf = (result: WeekResult) => decodedFrom.get(result);

// Every stat of every line in the order the lines were stored, without building a line. `open` is called once for each line and gives what `add` is handed for each of its stats.
export const foldStats = <T>(
	record: CollegeWeek,
	open: (pid: number) => T,
	add: (target: T, key: string, value: number) => void,
) => {
	let at = 0;
	let narrow = 0;
	let wide = 0;
	for (let line = 0; line < record.linePid.length; line++) {
		const target = open(record.linePid[line]!);
		for (let n = record.lineSize[line]!; n > 0; n--) {
			const key = record.valueKey[at++]!;
			const value = record.keyWide[key]
				? record.valueWide[wide++]!
				: record.valueValue[narrow++]!;
			add(target, record.keys[key]!, value);
		}
	}
};

// For each group of stat keys, the players who have a stat of one of them in the week. A game stores no zero, and one that did would only add a player to look at.
export const pidsWithStats = (
	record: CollegeWeek,
	groups: readonly (readonly string[])[],
) => {
	const found = groups.map(() => new Set<number>());
	const groupsOf = record.keys.map((key) =>
		groups.flatMap((keys, g) => (keys.includes(key) ? [g] : [])),
	);
	let at = 0;
	for (let line = 0; line < record.linePid.length; line++) {
		const pid = record.linePid[line]!;
		for (let n = record.lineSize[line]!; n > 0; n--) {
			for (const g of groupsOf[record.valueKey[at++]!]!) {
				found[g]!.add(pid);
			}
		}
	}
	return found;
};
