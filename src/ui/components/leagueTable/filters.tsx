import { SearchField, Segmented, useViewState } from "@fne/ui";
import { copy } from "../../copy.ts";

export type GamesKind = "regularSeason" | "playoffs" | "combined";

const GAMES: Record<GamesKind, string> = {
	regularSeason: copy.terms.regularSeason.label,
	playoffs: copy.terms.playoffs.label,
	combined: copy.playerStats.combined,
};

const ORDER: readonly GamesKind[] = ["regularSeason", "playoffs", "combined"];
const DEFAULT_KINDS: readonly GamesKind[] = ["regularSeason", "playoffs"];

// Regular season against playoffs, the same control and wording on every stats screen. Screens that have no combined view leave it out, and name the kinds they offer when they do
export const GamesFilter = <
	K extends GamesKind = "regularSeason" | "playoffs",
>({
	value,
	onChange,
	kinds,
}: {
	value: K;
	onChange: (kind: K) => void;
	kinds?: readonly K[];
}) => {
	const offered: readonly GamesKind[] = kinds ?? DEFAULT_KINDS;
	return (
		<Segmented
			label={copy.terms.games.label}
			items={ORDER.filter((id): id is K => offered.includes(id)).map((id) => ({
				id,
				label: GAMES[id],
			}))}
			value={value}
			onChange={onChange}
		/>
	);
};

// A search box on the left edge of the filter bar that narrows rows by name. What was typed survives leaving the screen
export const useNameSearch = <Row,>(
	rows: readonly Row[],
	nameOf: (row: Row) => string,
	label: string,
) => {
	const [query, setQuery] = useViewState("query", "");
	const needle = query.trim().toLowerCase();
	const found = needle
		? rows.filter((row) => nameOf(row).toLowerCase().includes(needle))
		: rows;
	const search = (
		<SearchField
			label={label}
			placeholder={label}
			value={query}
			onChange={setQuery}
		/>
	);
	return { rows: found, search, query };
};
