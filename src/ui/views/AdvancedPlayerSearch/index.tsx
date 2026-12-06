import type { View } from "@fne/contract";
import {
	Page,
	PageHeader,
	Panel,
	Table,
	useColumnSort,
	usePages,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import type { ResultRow } from "./columns.tsx";
import { SearchForm } from "./SearchForm.tsx";
import {
	usePlayerFetch,
	useSearchInputs,
	type SearchRun,
} from "./useAdvancedPlayerSearch.ts";
import { useResultTable } from "./useResultTable.ts";

const PAGE_SIZE = 50;

const ResultsTable = ({ rendered }: { rendered: SearchRun }) => {
	const { columns, rows, initialSort } = useResultTable(rendered);
	const sorted = useColumnSort(rows ?? [], columns, {
		key: initialSort,
		dir: "desc",
	});
	const { shown, pager } = usePages(sorted.rows, PAGE_SIZE);
	if (!rows) {
		return null;
	}
	return (
		<Panel
			title={copy.terms.players.label}
			meta={fill(copy.advancedPlayerSearch.count, { count: rows.length })}
			flush
		>
			<Table
				columns={columns}
				rows={shown}
				rowKey={(row: ResultRow) => row.index}
				sort={sorted.sort}
				empty={copy.advancedPlayerSearch.noPlayers}
				dense
			/>
			{pager}
		</Panel>
	);
};

const AdvancedPlayerSearch = (props: View<"advancedPlayerSearch">) => {
	const inputs = useSearchInputs(props);
	const { fetchingPlayers, rendered, updatePlayers } = usePlayerFetch(
		inputs,
		props,
	);
	return (
		<Page>
			<PageHeader title={copy.advancedPlayerSearch.title} />
			<SearchForm
				inputs={inputs}
				fetchingPlayers={fetchingPlayers}
				updatePlayers={updatePlayers}
			/>
			<ResultsTable key={rendered.run} rendered={rendered} />
		</Page>
	);
};

export default AdvancedPlayerSearch;
