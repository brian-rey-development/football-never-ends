import { niceDomain, type Domain } from "./scale.ts";

export type DotSort = "desc" | "asc" | "none";

export const dotDomain = (
	values: readonly number[],
	includeZero = false,
): Domain => {
	const finite = values.filter(Number.isFinite);
	if (finite.length === 0) {
		return [0, 1];
	}
	return niceDomain(includeZero ? [0, ...finite] : [...finite]);
};

export const sortByValue = <Row extends { value: number }>(
	rows: readonly Row[],
	sort: DotSort,
): Row[] => {
	if (sort === "none") {
		return [...rows];
	}
	const sign = sort === "desc" ? -1 : 1;
	return rows.toSorted((a, b) => sign * (a.value - b.value));
};
