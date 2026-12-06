import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { gzipSync } from "node:zlib";
import { serialize } from "node:v8";

export type Row = Record<string, unknown>;

// Identity fields hold a legitimate zero, such as team 0, so they always stay
const KEEP_ZERO = new Set(["tid", "pid", "gid", "rid", "season"]);

const isRow = (value: unknown): value is Row =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const rowsOf = (value: unknown): Row[] =>
	Array.isArray(value) ? value.filter(isRow) : [];

export const dropZeros = (row: Row): Row =>
	Object.fromEntries(
		Object.entries(row).filter(
			([key, value]) => value !== 0 || KEEP_ZERO.has(key),
		),
	);

export const dropPlayerStats = (player: Row): Row => ({
	...player,
	stats: rowsOf(player.stats).map(dropZeros),
});

// A box score keeps its team totals and its players' stats at the top level of each object, and nothing else in it is a stat
export const dropBoxScoreZeros = (game: Row): Row => ({
	...game,
	teams: rowsOf(game.teams).map((team) => ({
		...dropZeros(team),
		players: rowsOf(team.players).map(dropZeros),
	})),
});

export type Size = { rows: number; raw: number; gzip: number };

const NONE: Size = { rows: 0, raw: 0, gzip: 0 };

export const measure = (rows: readonly unknown[]): Size => {
	const bytes = rows.map((row) => serialize(row));
	return {
		rows: rows.length,
		raw: bytes.reduce((total, b) => total + b.length, 0),
		gzip: gzipSync(Buffer.concat(bytes)).length,
	};
};

const plus = (a: Size, b: Size): Size => ({
	rows: a.rows + b.rows,
	raw: a.raw + b.raw,
	gzip: a.gzip + b.gzip,
});

const minus = (a: Size, b: Size): Size => ({
	rows: a.rows - b.rows,
	raw: a.raw - b.raw,
	gzip: a.gzip - b.gzip,
});

export type StoreRows = Record<string, readonly Row[]>;

export type Part = { stored: Size; dropped: Size };

export type Report = {
	league: Part;
	playerStats: Part;
	teamStats: Part;
	boxScores: Part;
	stores: Record<string, Size>;
};

const part = (stored: Size, dropped: Size): Part => ({ stored, dropped });

const sizeStores = (stores: StoreRows) =>
	Object.fromEntries(
		Object.entries(stores).map(([name, rows]) => [name, measure(rows)]),
	);

const statParts = (stores: StoreRows, sizes: Record<string, Size>) => ({
	playerStats: part(
		measure((stores.players ?? []).map((p) => rowsOf(p.stats))),
		measure((stores.players ?? []).map((p) => dropPlayerStats(p).stats)),
	),
	teamStats: part(
		sizes.teamStats ?? NONE,
		measure((stores.teamStats ?? []).map(dropZeros)),
	),
	boxScores: part(
		sizes.games ?? NONE,
		measure((stores.games ?? []).map(dropBoxScoreZeros)),
	),
});

// Sizes the league as stored, then again with zero-valued stat keys dropped from p.stats, the teamStats rows and the box scores. The rows are transformed in memory and nothing is written back.
export const report = (stores: StoreRows): Report => {
	const sizes = sizeStores(stores);
	const parts = statParts(stores, sizes);
	const total = Object.values(sizes).reduce(plus, NONE);
	const saved = Object.values(parts).reduce(
		(sum, p) => plus(sum, minus(p.stored, p.dropped)),
		NONE,
	);
	return { league: part(total, minus(total, saved)), ...parts, stores: sizes };
};

export const writeReport = async (path: string, stores: StoreRows) => {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, JSON.stringify(report(stores), null, 2));
};

const DROPPERS: Record<string, (row: Row) => Row> = {
	players: dropPlayerStats,
	teamStats: dropZeros,
	games: dropBoxScoreZeros,
};

// The rows as stored and as they would be with zero stats dropped, one JSON file each, for loading into a real browser database
export const writeDumps = async (path: string, stores: StoreRows) => {
	const dropped = Object.fromEntries(
		Object.entries(stores).map(([name, rows]) => [
			name,
			DROPPERS[name] ? rows.map(DROPPERS[name]) : rows,
		]),
	);
	await mkdir(dirname(path), { recursive: true });
	await writeFile(`${path}.stored.json`, JSON.stringify(stores));
	await writeFile(`${path}.dropped.json`, JSON.stringify(dropped));
};
