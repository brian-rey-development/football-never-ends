export type Cell = readonly [number, number, number, number];
export type Table = number[][][][];
export type Tally = { hits: number; trials: number };
type Counted = Tally & { cell: Cell };
export type Counts = Map<string, Counted>;

export const addCount = (counts: Counts, cell: Cell, hit: boolean) => {
	const key = cell.join("/");
	const tally = counts.get(key) ?? { cell, hits: 0, trials: 0 };
	tally.hits += hit ? 1 : 0;
	tally.trials += 1;
	counts.set(key, tally);
};

export const total = (counted: Iterable<Tally>): Tally => {
	const sum = { hits: 0, trials: 0 };
	for (const t of counted) {
		sum.hits += t.hits;
		sum.trials += t.trials;
	}
	return sum;
};

export const buildTable = (
	shape: Cell,
	rateAt: (cell: Cell) => number,
): Table =>
	Array.from({ length: shape[0] }, (_, a) =>
		Array.from({ length: shape[1] }, (_, b) =>
			Array.from({ length: shape[2] }, (_, c) =>
				Array.from({ length: shape[3] }, (_, d) => rateAt([a, b, c, d])),
			),
		),
	);
