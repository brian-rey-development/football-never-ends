import { SearchField, Segmented, useViewState } from "@fne/ui";
import { copy } from "../../copy.ts";

export type GamesKind = "regularSeason" | "playoffs" | "combined";

const GAMES: Record<GamesKind, string> = {
	regularSeason: copy.terms.regularSeason.label,
	playoffs: copy.terms.playoffs.label,
	combined: copy.playerStats.combined,
};

// Regular season against playoffs, the same control and wording on every stats screen. Screens that have no combined view leave it out
export const GamesFilter = ({
	value,
	onChange,
	kinds = ["regularSeason", "playoffs"],
}: {
	value: GamesKind;
	onChange: (kind: GamesKind) => void;
	kinds?: readonly GamesKind[];
}) => (
	<Segmented
		label={copy.terms.games.label}
		items={kinds.map((id) => ({ id, label: GAMES[id] }))}
		value={value}
		onChange={onChange}
	/>
);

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
