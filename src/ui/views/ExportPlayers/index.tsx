import type { View } from "@fne/contract";
import { FilterBar, WorkspaceLayout } from "@fne/ui";
import { ImportExportLinks } from "../../components/ImportExportLinks.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { TeamSelect, type TeamChoice } from "../../components/TeamSelect.tsx";
import { copy, fill } from "../../copy.ts";
import { navigateLeague } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { Available } from "./Available.tsx";
import { Chosen } from "./Chosen.tsx";
import { ALL_TEAMS } from "./model.ts";
import {
	useExportPlayersState,
	type ExportPlayersState,
} from "./useExportPlayersState.ts";

const ALL_TEAMS_CHOICE: TeamChoice<typeof ALL_TEAMS>[] = [
	{ value: ALL_TEAMS, label: copy.terms.allTeams.label },
];

const Strip = ({
	season,
	state,
}: {
	season: number;
	state: ExportPlayersState;
}) => {
	const { season: current, startingSeason } = useLocal([
		"season",
		"startingSeason",
	]);
	return (
		<FilterBar>
			<TeamSelect
				value={state.filters.team}
				extra={ALL_TEAMS_CHOICE}
				onChange={(team) => state.setFilters({ ...state.filters, team })}
			/>
			{current > startingSeason ? (
				<SeasonSelect
					value={season}
					onChange={(next) => navigateLeague(["export_players", next])}
				/>
			) : null}
		</FilterBar>
	);
};

// Two lists side by side, the players that could go into the file and the ones that will, so a GM builds the file by moving players across
const ExportPlayers = (view: View<"exportPlayers">) => {
	const state = useExportPlayersState(view.players, view.season);
	return (
		<WorkspaceLayout
			header={{
				title: copy.exportPlayers.title,
				context: fill(copy.exportPlayers.context, { season: view.season }),
				actions: <ImportExportLinks current="export_players" />,
			}}
			strip={<Strip season={view.season} state={state} />}
			primary={<Available view={view} state={state} />}
			secondary={<Chosen season={view.season} state={state} />}
		/>
	);
};

export default ExportPlayers;
