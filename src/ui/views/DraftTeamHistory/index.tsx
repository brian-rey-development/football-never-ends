import type { DraftedPlayer } from "@fne/football";
import { countText } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import {
	AnalyticsLayout,
	Panel,
	TeamMark,
	teamAccentVars,
	type DetailPair,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { ClassChart } from "./ClassChart.tsx";
import { DraftedTable } from "../DraftHistory/DraftedTable.tsx";
import { bestPair, firstTeamPairs } from "../DraftHistory/summary.tsx";

const YOUR_TEAMS = [
	{ value: "your_teams" as const, label: copy.draftTeamHistory.yourTeams },
];

// With no team picked, each player counts while he is still with the team that drafted him, which covers every team the user ran
const stillHere = (
	players: readonly DraftedPlayer[],
	tid: number | undefined,
) =>
	players.filter(
		(p) => p.status.kind === "active" && p.status.tid === (tid ?? p.tid),
	).length;

const draftedValue = (players: readonly DraftedPlayer[]) =>
	players[0]
		? fill(copy.draftTeamHistory.pairs.drafted, {
				count: players.length,
				year: players[0].draftYear,
			})
		: players.length;

const teamPairs = (
	players: readonly DraftedPlayer[],
	tid: number | undefined,
): DetailPair[] => [
	{ label: copy.terms.drafted.label, value: draftedValue(players) },
	{
		label: copy.draftTeamHistory.tiles.onRoster,
		value: stillHere(players, tid),
	},
	bestPair(players),
	...firstTeamPairs(players),
];

// Every player one team drafted, class by class against the value each class earned, then what each player became
const DraftTeamHistory = ({
	team,
	football,
	starterOvrs,
}: View<"draftTeamHistory">) => {
	const { teamInfoCache, userTid } = useLocal(["teamInfoCache", "userTid"]);
	const tid = typeof team === "number" ? team : userTid;
	const info = teamInfoCache[tid];
	const title =
		typeof team === "number" && info
			? `${info.region} ${info.name}`
			: copy.draftTeamHistory.yourTeams;
	const players = football ?? [];
	return (
		<AnalyticsLayout
			header={{
				title,
				context: copy.draftHistory.context,
				media: <TeamMark team={markOfInfo(info)} size="xl" />,
				accent: teamAccentVars(info?.colors ?? []),
				facts: teamPairs(players, typeof team === "number" ? team : undefined),
				actions: (
					<TeamSelect
						value={team}
						extra={YOUR_TEAMS}
						onChange={(_, slug) => navigateLeague(["draft_team_history", slug])}
					/>
				),
			}}
			chart={<ClassChart players={players} />}
		>
			<Panel
				title={copy.draftTeamHistory.tableTitle}
				sub={countText(players.length, "pick")}
				flush
			>
				<DraftedTable
					players={players}
					by="year"
					empty={copy.draftHistory.empty}
					starterOvrs={starterOvrs}
				/>
			</Panel>
		</AnalyticsLayout>
	);
};

export default DraftTeamHistory;
