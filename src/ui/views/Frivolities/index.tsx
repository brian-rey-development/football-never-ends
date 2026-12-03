import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy } from "../../copy.ts";
import { EntityHeader, Grid, Page, Panel, Text } from "@fne/ui";
import {
	frivolities,
	frivolitiesMenu,
	type Category,
} from "../../util/frivolities.ts";
import { helpers } from "../../util/helpers.ts";

const CATEGORIES: { id: Category; title: string }[] = [
	{ id: "Player Rankings", title: copy.frivolities.categories.playerRankings },
	{ id: "Draft", title: copy.terms.draft.label },
	{ id: "Teams", title: copy.terms.teams.label },
	{ id: "Player Bios", title: copy.frivolities.categories.playerBios },
	{ id: "Trades", title: copy.terms.trades.label },
];

const CategoryPanel = ({ id, title }: (typeof CATEGORIES)[number]) => (
	<Panel title={title} span={6}>
		<ul className="ds-list">
			{frivolities[id].map((item) => (
				<li key={item.name}>
					<a href={helpers.leagueUrl(["frivolities", ...item.urlParts])}>
						{item.name}
					</a>
					<Text tone="sub">{item.description}</Text>
				</li>
			))}
		</ul>
	</Panel>
);

// Odd lists from the league's whole history, grouped by what they rank
const Frivolities = () => {
	useTitleBar({
		title: copy.frivolities.title,
		customMenu: frivolitiesMenu,
		hideBar: true,
	});
	return (
		<Page>
			<EntityHeader
				context={copy.frivolities.context}
				title={copy.frivolities.title}
				details={[copy.frivolities.details]}
			/>
			<Grid>
				{CATEGORIES.map((category) => (
					<CategoryPanel key={category.id} {...category} />
				))}
			</Grid>
		</Page>
	);
};

export default Frivolities;
