import { copy } from "../../copy.ts";
import { ExplorerLayout, Panel, Table, type Column } from "@fne/ui";
import { frivolities, type Category } from "../../util/frivolities.ts";
import { helpers } from "../../util/helpers.ts";

const CATEGORIES: { id: Category; title: string }[] = [
	{ id: "Player Rankings", title: copy.frivolities.categories.playerRankings },
	{ id: "Draft", title: copy.terms.draft.label },
	{ id: "Teams", title: copy.terms.teams.label },
	{ id: "Player Bios", title: copy.frivolities.categories.playerBios },
	{ id: "Trades", title: copy.terms.trades.label },
];

const ROWS = CATEGORIES.flatMap(({ id, title }) =>
	frivolities[id].map((item) => ({ ...item, category: title })),
);

type Row = (typeof ROWS)[number];

const columns: Column<Row>[] = [
	{
		key: "name",
		label: copy.frivolities.columns.list,
		align: "left",
		cell: (item) => (
			<a href={helpers.leagueUrl(["frivolities", ...item.urlParts])}>
				{item.name}
			</a>
		),
	},
	{
		key: "description",
		label: copy.frivolities.columns.shows,
		align: "left",
		fill: true,
		wrap: true,
		cell: (item) => item.description,
	},
];

// Odd lists from the league's whole history, grouped by what they rank
const Frivolities = () => (
	<ExplorerLayout
		header={{
			title: copy.frivolities.title,
			meta: copy.frivolities.details,
		}}
	>
		<Panel flush>
			<Table
				columns={columns}
				rows={ROWS}
				rowKey={(item) => item.name}
				groupOf={(item) => ({ key: item.category, label: item.category })}
			/>
		</Panel>
	</ExplorerLayout>
);

export default Frivolities;
