import { useId, useMemo } from "react";
import { useViewState, type Sort, type SortDir } from "@fne/ui";

type Value = number | string | undefined;

export type SortKey<Row> = {
	value: (row: Row) => Value;
	first: SortDir;
};

type State = { key: string; dir: SortDir };

const compare = (a: Value, b: Value, dir: SortDir) => {
	if (a === undefined || b === undefined) {
		return Number(a === undefined) - Number(b === undefined);
	}
	const order =
		typeof a === "string" || typeof b === "string"
			? String(a).localeCompare(String(b))
			: a - b;
	return dir === "asc" ? order : -order;
};

const flip = (dir: SortDir): SortDir => (dir === "asc" ? "desc" : "asc");

// Rows keep the order they arrive in until a column is picked, and equal values keep it too. The order survives leaving the screen, and name tells two tables of one screen apart
export const useTableSort = <Row>(
	rows: Row[],
	keys: Record<string, SortKey<Row>>,
	initial: State,
	name?: string,
) => {
	const id = useId();
	const [state, setState] = useViewState(`sort:${name ?? id}`, initial);
	const sorted = useMemo(() => {
		const key = keys[state.key];
		return key
			? [...rows].sort((a, b) => compare(key.value(a), key.value(b), state.dir))
			: rows;
	}, [rows, keys, state]);
	const sort: Sort = {
		key: state.key,
		dir: state.dir,
		onSort: (key) =>
			setState((current) => ({
				key,
				dir:
					current.key === key
						? flip(current.dir)
						: (keys[key]?.first ?? "desc"),
			})),
	};
	return { rows: sorted, sort };
};
