import { RATINGS } from "../constants.ts";
import type { PlayerRatings } from "../types.ts";
// What the numbers of a snapshot are the numbers of, which is the same for every row of a position, so rows share it
type RowLayout = {
	pos: string;
	ovrKeys: readonly string[] | undefined;
	potKeys: readonly string[] | undefined;
};

// Everything in a ratings row that an estimate reads, as numbers in one array that holds no pointers and no boxed numbers, because the heap held about 1.1 KB of the 2.7 KB of an entry in the list of values this replaced
export type RowSnapshot = { layout: RowLayout; numbers: Float32Array };

// Stands in for a value that is not a number, so a missing rating never matches a rating
const MISSING = Number.NEGATIVE_INFINITY;

// A rating, an ovr and a season are whole numbers far below what a 32 bit float holds exactly, so half the bytes of a 64 bit one keep every value a row can have. A value that is not exact is compared as the float it was stored as.
const toNumber = (value: unknown) =>
	Math.fround(typeof value === "number" ? value : MISSING);

const ROW_HEAD_FIELDS = 4;

const MAX_LAYOUTS = 1_000;
const layouts = new Map<string, RowLayout>();

// A layout is compared by content, so which object a snapshot holds only decides how much memory rows share
const getLayout = (row: PlayerRatings, withOvrs: boolean): RowLayout => {
	const ovrKeys = withOvrs && row.ovrs ? Object.keys(row.ovrs) : undefined;
	const potKeys = withOvrs && row.pots ? Object.keys(row.pots) : undefined;
	const id = JSON.stringify([row.pos, ovrKeys, potKeys]);
	const known = layouts.get(id);
	if (known) {
		return known;
	}
	if (layouts.size >= MAX_LAYOUTS) {
		layouts.clear();
	}
	const layout = { pos: row.pos, ovrKeys, potKeys };
	layouts.set(id, layout);
	return layout;
};

const appendRecord = (
	numbers: number[],
	record: Record<string, number> | undefined,
	keys: readonly string[] | undefined,
) => {
	for (const key of keys ?? []) {
		numbers.push(toNumber(record?.[key]));
	}
};

export const getRowValues = (
	row: PlayerRatings,
	withOvrs: boolean,
): RowSnapshot => {
	// Rating keys differ by sport, so the row is read through a plain record
	const record: Record<string, unknown> = row;
	const layout = getLayout(row, withOvrs);
	const numbers = [
		toNumber(row.ovr),
		toNumber(row.pot),
		toNumber(row.season),
		toNumber(row.injuryIndex),
	];
	for (const key of RATINGS) {
		numbers.push(toNumber(record[key]));
	}
	appendRecord(numbers, row.ovrs, layout.ovrKeys);
	appendRecord(numbers, row.pots, layout.potKeys);
	return { layout, numbers: Float32Array.from(numbers) };
};

// Object.is, so a NaN rating still matches its cached entry. Reads the row in the order getRowValues wrote it and builds nothing, because this runs on every lookup and a hit is the usual case. Returns where the next record starts, or -1.
const matchesRecord = (
	numbers: Float32Array,
	start: number,
	keys: readonly string[] | undefined,
	record: Record<string, number> | undefined,
) => {
	if (record === undefined || keys === undefined) {
		return record === undefined && keys === undefined ? start : -1;
	}
	let count = 0;
	let i = start;
	for (const key in record) {
		if (keys[count] !== key || !Object.is(numbers[i], toNumber(record[key]))) {
			return -1;
		}
		count += 1;
		i += 1;
	}
	return count === keys.length ? i : -1;
};

const matchesHead = ({ layout, numbers }: RowSnapshot, row: PlayerRatings) =>
	layout.pos === row.pos &&
	Object.is(numbers[0], toNumber(row.ovr)) &&
	Object.is(numbers[1], toNumber(row.pot)) &&
	Object.is(numbers[2], toNumber(row.season)) &&
	Object.is(numbers[3], toNumber(row.injuryIndex));

export const matchesRow = (
	snapshot: RowSnapshot,
	row: PlayerRatings,
	withOvrs: boolean,
) => {
	const { layout, numbers } = snapshot;
	if (!matchesHead(snapshot, row)) {
		return false;
	}
	const record: Record<string, unknown> = row;
	let i = ROW_HEAD_FIELDS;
	for (const key of RATINGS) {
		if (!Object.is(numbers[i], toNumber(record[key]))) {
			return false;
		}
		i += 1;
	}
	if (!withOvrs) {
		return numbers.length === i;
	}
	const afterOvrs = matchesRecord(numbers, i, layout.ovrKeys, row.ovrs);
	if (afterOvrs < 0) {
		return false;
	}
	return (
		matchesRecord(numbers, afterOvrs, layout.potKeys, row.pots) ===
		numbers.length
	);
};

// Rows are mutated in place by player.develop and god mode, so a row's identity only finds its cached entry, and the row's values decide whether that entry is still valid. Comparing values is much cheaper than building and hashing a key out of them.
export const createRowIds = () => {
	const ids = new WeakMap<object, number>();
	let nextId = 0;
	return (row: PlayerRatings) => {
		let id = ids.get(row);
		if (id === undefined) {
			id = nextId;
			nextId += 1;
			ids.set(row, id);
		}
		return id;
	};
};
