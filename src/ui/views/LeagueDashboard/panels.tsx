import type { View } from "@fne/contract";
import { Bracket, Panel, TextLink } from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { seriesOf } from "../Playoffs/bracket.tsx";
import { copy } from "../../copy.ts";

type Props = View<"leagueDashboard">;
type Series = NonNullable<Props["series"]>;

const currentRound = (
	props: Props,
	series: Series,
	{ season, userTid }: { season: number; userTid: number },
) => ({
	key: "current",
	label: props.seriesTitle,
	series: [
		seriesOf(series, "current", props.numGamesToWinSeries, {
			view: { season },
			userTid,
		}),
	],
});

const SeriesBracket = ({ props, series }: { props: Props; series: Series }) => {
	const { userTid, season } = useLocal(["userTid", "season"]);
	return (
		<Bracket
			label={props.seriesTitle}
			layout="forward"
			rounds={[currentRound(props, series, { season, userTid })]}
		/>
	);
};

// Once the playoffs start, the series the team is in replaces the race for a seed
export const SeriesPanel = ({ props }: { props: Props }) =>
	props.series ? (
		<Panel
			title={copy.leagueDashboard.series.title}
			actions={
				<TextLink href={helpers.leagueUrl(["playoffs"])}>
					{copy.leagueDashboard.series.link}
				</TextLink>
			}
		>
			<SeriesBracket props={props} series={props.series} />
		</Panel>
	) : null;
