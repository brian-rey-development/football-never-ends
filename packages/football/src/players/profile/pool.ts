import {
	FG_ATT,
	FG_MADE,
	type MetricContext,
	type StatTotals,
} from "./metrics.ts";

export type MutableTotals = Record<string, number>;

export type PoolEntry = {
	pid: number;
	name: string;
	abbrev?: string;
	mine: boolean;
	totals: StatTotals;
	context: MetricContext;
	volume: number;
	salary: number | undefined;
};

export type SeasonPool = {
	qualified: PoolEntry[];
	subject: PoolEntry;
	league: StatTotals;
};

export const add = (target: MutableTotals, source: object) => {
	for (const [key, value] of Object.entries(source)) {
		if (typeof value === "number") {
			target[key] = (target[key] ?? 0) + value;
		}
	}
	return target;
};

const sumKeys = (t: StatTotals, keys: readonly string[]) =>
	keys.reduce((acc, key) => acc + (t[key] ?? 0), 0);

// Box score and season rows store the parts, the tables show the totals
export const derive = (t: StatTotals): StatTotals => ({
	...t,
	defTck: (t.defTckSolo ?? 0) + (t.defTckAst ?? 0),
	fg: sumKeys(t, FG_MADE),
	fga: sumKeys(t, FG_ATT),
});

const withLeague = (entry: PoolEntry, league: StatTotals): PoolEntry => ({
	...entry,
	context: { ...entry.context, league },
});

const sumTotals = (entries: PoolEntry[]) =>
	derive(entries.reduce<MutableTotals>((acc, e) => add(acc, e.totals), {}));

// A share of the busiest player's volume, so the cut scales with the season length and the point in the season
const qualify = (entries: PoolEntry[], share: number) => {
	const minVolume = Math.max(0, ...entries.map((e) => e.volume)) * share;
	return entries.filter((e) => e.volume > 0 && e.volume >= minVolume);
};

// The league is everyone at the position, so every entry reads its metrics against the same totals
export const buildSeasonPool = (
	others: PoolEntry[],
	subject: PoolEntry,
	minVolumeShare: number,
): SeasonPool => {
	const everyone = [...others, subject];
	const league = sumTotals(everyone);
	const qualified = qualify(everyone, minVolumeShare).map((e) =>
		withLeague(e, league),
	);
	return { qualified, subject: withLeague(subject, league), league };
};
