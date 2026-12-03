import { boxMullerWith, clamp01, mean } from "@fne/kernel";

// Every person in the front office, owner, GM or head coach, carries attributes on the same 0 to 1 scale with 0.5 as the league norm, drawn around an archetype's means and re-centered so a league stays neutral on average.
export const ATTRIBUTE_CENTER = 0.5;
export const ATTRIBUTE_SPREAD = 0.15;

export type Attributes<K extends string> = Record<K, number>;

const buildAttributes = <K extends string>(
	keys: readonly K[],
	pick: (key: K) => number,
): Attributes<K> => {
	const result = {} as Attributes<K>;
	for (const key of keys) {
		result[key] = pick(key);
	}
	return result;
};

export const neutralAttributes = <K extends string>(
	keys: readonly K[],
): Attributes<K> => buildAttributes(keys, () => ATTRIBUTE_CENTER);

// Keys are drawn in the order given, so that order is part of every seeded league and must not change
export const drawAttributes = <K extends string>(
	keys: readonly K[],
	means: Partial<Record<K, number>>,
	rng: () => number,
	spread = ATTRIBUTE_SPREAD,
): Attributes<K> =>
	buildAttributes(keys, (key) =>
		clamp01(boxMullerWith(rng, means[key] ?? ATTRIBUTE_CENTER, spread)),
	);

// With people already in place (fixed), only the batch moves, by enough that the batch and the fixed people together average 0.5
export const centerAttributes = <K extends string>(
	keys: readonly K[],
	batch: readonly Attributes<K>[],
	fixed: readonly Attributes<K>[] = [],
): Attributes<K>[] => {
	if (batch.length === 0) {
		return [];
	}
	const shifts = buildAttributes(keys, (key) => {
		const own =
			ATTRIBUTE_CENTER - (mean(batch.map((a) => a[key])) ?? Number.NaN);
		if (fixed.length === 0) {
			return own;
		}
		const fixedGap =
			ATTRIBUTE_CENTER - (mean(fixed.map((a) => a[key])) ?? Number.NaN);
		return own + (fixed.length / batch.length) * fixedGap;
	});
	return batch.map((a) =>
		buildAttributes(keys, (key) => clamp01(a[key] + shifts[key])),
	);
};

// -1 to 1 around the league norm, the form most effects scale with
export const centered = (value: number) => (value - ATTRIBUTE_CENTER) * 2;
