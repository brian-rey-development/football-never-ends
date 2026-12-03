export type IndexedRow = Record<string, unknown>;

// An index maps each key to the rows with that key
export type Buckets = Record<string, IndexedRow[]>;

// A row's place in an index, or undefined if the row is not in it
export type Placement = { key: unknown } | undefined;

const MAX_ARRAY_INDEX = 2 ** 32 - 2;

// JavaScript orders object keys like these numerically, whatever order they were added in
export const isArrayIndex = (key: string) => {
	const value = Number(key);
	return (
		Number.isInteger(value) &&
		value >= 0 &&
		value <= MAX_ARRAY_INDEX &&
		String(value) === key
	);
};

const getId = (row: IndexedRow, pk: string) => Number(row[pk]);

export const samePlacement = (a: Placement, b: Placement) =>
	a && b ? a.key === b.key : a === b;

// Primary key order, the order a full rebuild produces, since it adds rows in primary key order
const findInsertPosition = (bucket: IndexedRow[], id: number, pk: string) => {
	let low = 0;
	let high = bucket.length;
	while (low < high) {
		const middle = Math.floor((low + high) / 2);
		if (getId(bucket[middle]!, pk) < id) {
			low = middle + 1;
		} else {
			high = middle;
		}
	}
	return low;
};

// Returns whether the first row of the bucket changed
const insertRow = (
	buckets: Buckets,
	key: string,
	row: IndexedRow,
	pk: string,
) => {
	const bucket = buckets[key];
	if (!bucket) {
		buckets[key] = [row];
		return true;
	}
	const position = findInsertPosition(bucket, getId(row, pk), pk);
	bucket.splice(position, 0, row);
	return position === 0;
};

// Returns whether the first row of a remaining bucket changed
const removeRow = (buckets: Buckets, key: string, position: number) => {
	const bucket = buckets[key]!;
	if (bucket.length === 1) {
		delete buckets[key];
		return false;
	}
	bucket.splice(position, 1);
	return position === 0;
};

// A full rebuild adds each key when its first row appears. Rows come in primary key order, so keys that are not array indexes end up ordered by the lowest primary key in their bucket. Range queries return rows in key order, so this has to match.
const isInRebuildOrder = (buckets: Buckets, pk: string) => {
	let previous = -Infinity;
	for (const key of Object.keys(buckets)) {
		if (!isArrayIndex(key)) {
			const id = getId(buckets[key]![0]!, pk);
			if (id < previous) {
				return false;
			}
			previous = id;
		}
	}
	return true;
};

const orderKeysLikeRebuild = (buckets: Buckets, pk: string) => {
	const keys = Object.keys(buckets);
	const otherKeys = keys
		.filter((key) => !isArrayIndex(key))
		.sort((a, b) => getId(buckets[a]![0]!, pk) - getId(buckets[b]![0]!, pk));
	const ordered: Buckets = {};
	for (const key of [...keys.filter(isArrayIndex), ...otherKeys]) {
		ordered[key] = buckets[key]!;
	}
	return ordered;
};

const findRow = (buckets: Buckets, row: IndexedRow, key: string) => {
	const position = buckets[key]?.indexOf(row) ?? -1;
	return position < 0 ? undefined : { key, position };
};

// Moves row from one placement to another in place, the same as rebuilding the index from scratch. Returns the buckets, which are a new object only if keys had to be reordered, or undefined if row is not where from says, in which case nothing was changed and the index needs a rebuild.
export const moveRow = (
	buckets: Buckets,
	row: IndexedRow,
	from: Placement,
	to: Placement,
	pk: string,
) => {
	const source = from && findRow(buckets, row, String(from.key));
	if (from && !source) {
		return undefined;
	}

	const firstRowChanged = [
		source && removeRow(buckets, source.key, source.position) && source.key,
		to && insertRow(buckets, String(to.key), row, pk) && String(to.key),
	];
	const mayBeOutOfOrder = firstRowChanged.some(
		(key) => typeof key === "string" && !isArrayIndex(key),
	);
	return mayBeOutOfOrder && !isInRebuildOrder(buckets, pk)
		? orderKeysLikeRebuild(buckets, pk)
		: buckets;
};

export const recordPlacement = (
	keys: Map<IndexedRow, unknown>,
	row: IndexedRow,
	to: Placement,
) => {
	if (to) {
		keys.set(row, to.key);
	} else {
		keys.delete(row);
	}
};
