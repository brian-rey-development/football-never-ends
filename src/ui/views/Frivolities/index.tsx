import { copy } from "../../copy.ts";
import { Grid, Page, PageHeader, Panel, Table, type Column } from "@fne/ui";
import { frivolities, type Category } from "../../util/frivolities.ts";
import { helpers } from "../../util/helpers.ts";

type Frivolity = (typeof frivolities)[Category][number];

const CATEGORIES: { id: Category; title: string }[] = [
	{ id: "Player Rankings", title: copy.frivolities.categories.playerRankings },
	{ id: "Draft", title: copy.terms.draft.label },
	{ id: "Teams", title: copy.terms.teams.label },
	{ id: "Player Bios", title: copy.frivolities.categories.playerBios },
	{ id: "Trades", title: copy.terms.trades.label },
];

const columns: Column<Frivolity>[] = [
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

const CategoryPanel = ({ id, title }: (typeof CATEGORIES)[number]) => (
	<Panel title={title} span={6} flush>
		<Table
			columns={columns}
			rows={frivolities[id]}
			rowKey={(item) => item.name}
		/>
	</Panel>
);

// Odd lists from the league's whole history, grouped by what they rank
const Frivolities = () => (
	<Page>
		<PageHeader
			title={copy.frivolities.title}
			meta={copy.frivolities.details}
		/>
		<Grid>
			{CATEGORIES.map((category) => (
				<CategoryPanel key={category.id} {...category} />
			))}
		</Grid>
	</Page>
);

export default Frivolities;
