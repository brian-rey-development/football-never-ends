import type { View } from "@fne/contract";
import { ExplorerLayout, Panel } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useNameSearch } from "../../components/leagueTable/filters.tsx";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { fullName } from "../../util/links.ts";
import type { ResultRow } from "./columns.tsx";
import { SearchControls } from "./SearchControls.tsx";
import {
	usePlayerFetch,
	useSearchInputs,
	type SearchInputs,
	type SearchRun,
} from "./useAdvancedPlayerSearch.ts";
import { useResultTable } from "./useResultTable.ts";

type Props = {
	inputs: SearchInputs;
	rendered: SearchRun;
	fetchingPlayers: boolean;
	updatePlayers: () => Promise<void>;
};

const contextOf = ({ seasonStart, seasonEnd }: SearchRun) =>
	seasonStart === seasonEnd
		? fill(copy.players.shared.seasonContext, { season: seasonEnd })
		: fill(copy.advancedPlayerSearch.seasons, {
				from: seasonStart,
				to: seasonEnd,
			});

// Keyed by the run, so each search starts its table with its own columns, sort and page
const Results = ({
	inputs,
	rendered,
	fetchingPlayers,
	updatePlayers,
}: Props) => {
	const { columns, rows, initialSort } = useResultTable(rendered);
	const search = useNameSearch(
		rows ?? [],
		({ player }) => fullName(player),
		copy.leagueTable.findPlayer,
	);
	const table = useLeagueTable<ResultRow>({
		name: "advanced-player-search",
		columns,
		rows: search.rows,
		rowKey: (row) => row.index,
		initialSort: { key: initialSort, dir: "desc" },
		resetKey: search.query,
		rank: true,
		configurable: true,
		empty: copy.advancedPlayerSearch.noPlayers,
	});
	return (
		<ExplorerLayout
			header={{
				title: copy.advancedPlayerSearch.title,
				context: contextOf(rendered),
			}}
			filters={
				<SearchControls
					inputs={inputs}
					fetchingPlayers={fetchingPlayers}
					updatePlayers={updatePlayers}
					search={search.search}
					columns={table.control}
				/>
			}
		>
			{rows ? (
				<Panel
					title={copy.terms.players.label}
					sub={fill(copy.leagueTable.playerCount, {
						count: search.rows.length,
					})}
					flush
				>
					{table.body}
				</Panel>
			) : null}
		</ExplorerLayout>
	);
};

// Players that meet custom stat criteria across seasons. The criteria are edited in the strip and run on Search, which also writes them to the address so a search can be shared
const AdvancedPlayerSearch = (props: View<"advancedPlayerSearch">) => {
	const inputs = useSearchInputs(props);
	const { fetchingPlayers, rendered, updatePlayers } = usePlayerFetch(
		inputs,
		props,
	);
	return (
		<Results
			key={rendered.run}
			inputs={inputs}
			rendered={rendered}
			fetchingPlayers={fetchingPlayers}
			updatePlayers={updatePlayers}
		/>
	);
};

export default AdvancedPlayerSearch;
