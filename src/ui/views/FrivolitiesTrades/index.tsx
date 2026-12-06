import { copy } from "../../copy.ts";
import { Table, Page, Panel, usePages, useColumnSort } from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { navigateLeague } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { FrivolityHeader } from "../Frivolities/shared.tsx";
import { COLUMNS } from "./columns.tsx";
import type { TradesView } from "./model.ts";

const TITLE: Record<string, string> = {
	biggest: copy.frivolitiesTrades.titles.biggest,
	lopsided: copy.frivolitiesTrades.titles.lopsided,
};

const FILTERS = [
	{ value: "all" as const, label: copy.terms.allTeams.label },
	{ value: "watch" as const, label: copy.frivolitiesTrades.watchList },
];

const PAGE_SIZE = 25;

// The league's notable trades, ranked by the players involved or by how far apart the two sides' returns ended up
const FrivolitiesTrades = ({ description, team, trades, type }: TradesView) => {
	const { userTids } = useLocal(["userTids"]);
	const { sort, rows } = useColumnSort(trades, COLUMNS, {
		key: "rank",
		dir: "asc",
	});
	const { shown, pager } = usePages(rows, PAGE_SIZE, `${type}-${team}`);
	return (
		<Page>
			<FrivolityHeader
				title={TITLE[type] ?? copy.terms.trades.label}
				meta={description}
				facts={[{ label: copy.terms.trades.label, value: trades.length }]}
				actions={
					<TeamSelect
						value={team}
						extra={FILTERS}
						onChange={(_, slug) =>
							navigateLeague(["frivolities", "trades", type, slug])
						}
					/>
				}
			/>
			<Panel title={copy.terms.trades.label} flush>
				<Table
					columns={COLUMNS}
					rows={shown}
					rowKey={(trade) => trade.eid}
					isSubject={(trade) =>
						trade.teams.some((side) => userTids.includes(side.tid))
					}
					sort={sort}
					empty={copy.frivolitiesTrades.none}
				/>
				{pager}
			</Panel>
		</Page>
	);
};

export default FrivolitiesTrades;
