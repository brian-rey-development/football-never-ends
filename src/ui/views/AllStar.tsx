import type { View } from "@fne/contract";
import { ButtonLink, Grid, Page, PageHeader, Panel, Text } from "@fne/ui";
import { copy } from "../copy.ts";
import { helpers } from "../util/helpers.ts";

type Props = View<"allStar">;

type Destination = {
	title: string;
	text: string;
	link: string;
	href: string;
};

const destinationsOf = ({ allStarType }: Props): Destination[] => [
	{
		...copy.allStar.teams,
		href: helpers.leagueUrl(["all_star", "teams"]),
	},
	{
		title: copy.allStar.game.title,
		text:
			allStarType === "byConf"
				? copy.allStar.game.textByConf
				: copy.allStar.game.textLeague,
		link: copy.allStar.game.link,
		href: helpers.leagueUrl(["daily_schedule"]),
	},
	{
		...copy.allStar.history,
		href: helpers.leagueUrl(["all_star", "history"]),
	},
];

const AllStar = (props: Props) => (
	<Page>
		<PageHeader title={copy.allStar.title} />
		<Grid>
			{destinationsOf(props).map((destination) => (
				<Panel
					key={destination.href}
					title={destination.title}
					span={4}
					actions={
						<ButtonLink href={destination.href}>{destination.link}</ButtonLink>
					}
				>
					<Text tone="sub" as="p">
						{destination.text}
					</Text>
				</Panel>
			))}
		</Grid>
	</Page>
);

export default AllStar;
