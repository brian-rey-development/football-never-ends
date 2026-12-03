import type { DraftedPlayer } from "@fne/football";
import { countText } from "../../../common/countText.ts";
import type { View } from "@fne/contract";
import {
	EntityHeader,
	Grid,
	Page,
	Panel,
	StatGrid,
	TeamMark,
	type StatItem,
} from "@fne/ui";
import { TeamSelect } from "../../components/TeamSelect.tsx";
import { teamAccentVars } from "@fne/ui";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { markOfInfo } from "../../util/teamMark.ts";
import { ClassChart } from "./ClassChart.tsx";
import { DraftedTable } from "../DraftHistory/DraftedTable.tsx";
import { bestItem, firstTeamItem } from "../DraftHistory/summary.ts";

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

const teamItems = (
	players: readonly DraftedPlayer[],
	tid: number | undefined,
): StatItem[] => [
	{
		label: copy.terms.drafted.label,
		value: players.length,
		note: players[0]
			? fill(copy.draftTeamHistory.tiles.since, { year: players[0].draftYear })
			: undefined,
	},
	{
		label: copy.draftTeamHistory.tiles.onRoster,
		value: stillHere(players, tid),
	},
	bestItem(players),
	...firstTeamItem(players),
];

// Every player one team drafted, oldest class first, with what each became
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
	useTitleBar({
		title: fill(copy.draftTeamHistory.pageTitle, { title }),
		hideBar: true,
	});
	const players = football ?? [];
	return (
		<Page accent={teamAccentVars(info?.colors ?? [])}>
			<EntityHeader
				media={<TeamMark team={markOfInfo(info)} size="xl" />}
				context={copy.draftHistory.context}
				title={title}
				actions={
					<TeamSelect
						value={team}
						extra={YOUR_TEAMS}
						onChange={(_, slug) => navigateLeague(["draft_team_history", slug])}
					/>
				}
				summary={
					<StatGrid
						size="sm"
						items={teamItems(
							players,
							typeof team === "number" ? team : undefined,
						)}
					/>
				}
			/>
			<Grid>
				<ClassChart players={players} />
				<Panel title={countText(players.length, "pick")} span={12} flush>
					<DraftedTable
						players={players}
						by="year"
						empty={copy.draftHistory.empty}
						starterOvrs={starterOvrs}
					/>
				</Panel>
			</Grid>
		</Page>
	);
};

export default DraftTeamHistory;
