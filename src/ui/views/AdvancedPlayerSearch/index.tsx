import type { View } from "@fne/contract";
import { toolPage } from "../../components/ToolFrame.tsx";
import { DataTable } from "../../components/DataTable/index.tsx";
import { copy } from "../../copy.ts";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { DEFAULT_COLS } from "./columns.ts";
import { SearchForm } from "./SearchForm.tsx";
import { usePlayerFetch, useSearchInputs } from "./useAdvancedPlayerSearch.ts";
import { useResultTable } from "./useResultTable.ts";

const AdvancedPlayerSearch = (props: View<"advancedPlayerSearch">) => {
	const inputs = useSearchInputs(props);
	const { fetchingPlayers, rendered, updatePlayers } = usePlayerFetch(
		inputs,
		props,
	);

	useTitleBar({
		hideBar: true,
		title: copy.advancedPlayerSearch.title,
	});

	const { cols, rows } = useResultTable(rendered, inputs.playoffs);

	return (
		<>
			<SearchForm
				inputs={inputs}
				fetchingPlayers={fetchingPlayers}
				updatePlayers={updatePlayers}
			/>

			{!rows ? null : rows.length === 0 ? (
				copy.advancedPlayerSearch.noPlayers
			) : (
				<DataTable
					cols={cols}
					defaultSort={[DEFAULT_COLS.length, "desc"]}
					defaultStickyCols={window.mobile ? 0 : 1}
					name="AdvancedPlayerSearch"
					pagination
					rows={rows}
				/>
			)}
		</>
	);
};

export default toolPage(AdvancedPlayerSearch, {
	context: "Players",
	title: copy.advancedPlayerSearch.title,
	details: [copy.advancedPlayerSearch.detail],
});
