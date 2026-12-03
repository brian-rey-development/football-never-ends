import { PHASE_TEXT } from "../../../common/constants.ts";
import type { View } from "@fne/contract";
import { Cluster, EntityHeader, Page, TeamMark } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { AfterCharts } from "./AfterCharts.tsx";
import type { Team } from "./assets.ts";
import { Exchange } from "./Exchange.tsx";
import { SinceTrade } from "./SinceTrade.tsx";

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

// Three reads in order: what changed hands, what each team has gotten from it since, and how both seasons went after
const TradeSummary = (props: Props) => {
	useTitleBar({ title: copy.tradeSummary.pageTitle, hideBar: true });
	const [a, b] = props.teams;
	return (
		<Page>
			<EntityHeader
				media={<Marks teams={props.teams} />}
				context={fill(copy.tradeSummary.context, {
					season: props.season,
					phase: PHASE_TEXT[props.phase],
				})}
				title={fill(copy.tradeSummary.title, {
					a: a?.name ?? "",
					b: b?.name ?? "",
				})}
			/>
			<Exchange
				teams={props.teams}
				season={props.season}
				starterOvrs={props.starterOvrs}
			/>
			<SinceTrade teams={props.teams} season={props.season} />
			<AfterCharts {...props} />
		</Page>
	);
};

export default TradeSummary;
