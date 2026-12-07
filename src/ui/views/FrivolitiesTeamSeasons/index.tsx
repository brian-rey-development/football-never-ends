import { copy } from "../../copy.ts";
import { ExplorerLayout, Panel, Table, useColumnSort, usePages } from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import { frivolityHeader } from "../Frivolities/shared.tsx";
import { columns } from "./columns.tsx";
import type { SeasonsView } from "./model.ts";

const PAGE_SIZE = 50;

// Notable team seasons from the league's history, such as the best teams or the oldest champions
const FrivolitiesTeamSeasons = (view: SeasonsView) => {
	const { userTid } = useLocal(["userTid"]);
	const cols = columns(view);
	const { sort, rows } = useColumnSort(
		view.teamSeasons,
		cols,
		{ key: "rank", dir: "asc" },
		"seasons",
	);
	const { shown, pager } = usePages(rows, PAGE_SIZE, view.type, "seasons");
	return (
		<ExplorerLayout
			header={frivolityHeader({ title: view.title, meta: view.description })}
		>
			<Panel
				title={copy.terms.seasons.label}
				meta={copy.frivolitiesTeamSeasons.panelMeta}
				flush
			>
				<Table
					columns={cols}
					rows={shown}
					sort={sort}
					rowKey={(ts) => ts.rank}
					isSubject={(ts) => ts.tid === userTid}
					empty={copy.frivolitiesTeamSeasons.none}
				/>
				{pager}
			</Panel>
		</ExplorerLayout>
	);
};

export default FrivolitiesTeamSeasons;
