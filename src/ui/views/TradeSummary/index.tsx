import { PHASE_TEXT } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import { Cluster, Panel, ProfileLayout, StatGrid, TeamMark } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { AfterCharts } from "./AfterCharts.tsx";
import type { Team } from "./assets.ts";
import { chartKinds } from "./model.ts";
import { Exchange } from "./Exchange.tsx";
import { SinceTrade, avItem } from "./SinceTrade.tsx";

type Props = View<"tradeSummary">;

const Marks = ({ teams }: { teams: readonly Team[] }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return (
		<Cluster gap="xs">
			{teams.map((team) => (
				<TeamMark
					key={team.tid}
					team={markOfInfo(teamInfoCache[team.tid])}
					size="lg"
				/>
			))}
		</Cluster>
	);
};

// Who has gotten more from the trade and how both seasons went after sit first, then what changed hands and each player's path since
const TradeSummary = (props: Props) => {
	const [a, b] = props.teams;
	const charted = chartKinds(props.seasonsToPlot).length > 0;
	const exchange = (
		<Exchange
			teams={props.teams}
			season={props.season}
			starterOvrs={props.starterOvrs}
		/>
	);
	return (
		<ProfileLayout
			identity={{
				media: <Marks teams={props.teams} />,
				context: fill(copy.tradeSummary.context, {
					season: props.season,
					phase: PHASE_TEXT[props.phase],
				}),
				name: fill(copy.tradeSummary.title, {
					a: a?.name ?? "",
					b: b?.name ?? "",
				}),
			}}
			side={
				<Panel title={copy.tradeSummary.value.title}>
					<StatGrid items={props.teams.map(avItem)} size="sm" columns={1} />
				</Panel>
			}
			main={charted ? <AfterCharts {...props} /> : exchange}
		>
			{charted ? exchange : null}
			<SinceTrade teams={props.teams} season={props.season} />
		</ProfileLayout>
	);
};

export default TradeSummary;
