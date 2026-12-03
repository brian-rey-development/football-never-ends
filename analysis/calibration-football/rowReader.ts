export type RowReader<C extends string> = {
	text: (c: C) => string;
	number: (c: C) => number | undefined;
	flag: (c: C) => boolean;
	id: (c: C) => string | undefined;
};

const MISSING = new Set(["", "NA"]);
const TRUE_VALUES = new Set(["1", "1.0", "TRUE", "true"]);

export const columnIndex = <C extends string>(
	header: readonly string[],
	columns: readonly C[],
): ReadonlyMap<C, number> => {
	const missing = columns.filter((c) => !header.includes(c));
	if (missing.length > 0) {
		throw new Error(
			`nflverse header is missing required columns: ${missing.join(", ")}`,
		);
	}
	return new Map(columns.map((c) => [c, header.indexOf(c)]));
};

export const readerFor = <C extends string>(
	row: readonly string[],
	index: ReadonlyMap<C, number>,
): RowReader<C> => {
	const text = (c: C) => row[index.get(c)!] ?? "";
	const number = (c: C) => {
		const raw = text(c);
		return MISSING.has(raw) || !Number.isFinite(Number(raw))
			? undefined
			: Number(raw);
	};
	return {
		text,
		number,
		flag: (c) => TRUE_VALUES.has(text(c)),
		id: (c) => (MISSING.has(text(c)) ? undefined : text(c)),
	};
};
