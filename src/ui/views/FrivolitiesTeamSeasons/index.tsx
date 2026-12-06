import { copy } from "../../copy.ts";
import { Table, Page, Panel, useColumnSort, usePages } from "@fne/ui";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import { columns } from "./columns.tsx";
import type { SeasonsView } from "./model.ts";

const PAGE_SIZE = 50;

// Notable team seasons from the league's history, such as the best teams or the oldest champions
const FrivolitiesTeamSeasons = (view: SeasonsView) => {
	const { userTid } = useLocal(["userTid"]);
	const cols = columns(view);
	const { sort, rows } = useColumnSort(view.teamSeasons, cols, {
		key: "rank",
		dir: "asc",
	});
	const { shown, pager } = usePages(rows, PAGE_SIZE, view.type);
	return (
		<Page>
			<FrivolityHeader title={view.title} meta={view.description} />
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
		</Page>
	);
};

export default FrivolitiesTeamSeasons;
