import type { View } from "@fne/contract";
import { Grid, Page, PageHeader } from "@fne/ui";
import { ImportExportLinks } from "../../components/ImportExportLinks.tsx";
import { SeasonSelect } from "../../components/SeasonSelect.tsx";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { navigateLeague } from "../../util/links.ts";
import { Available } from "./Available.tsx";
import { Chosen } from "./Chosen.tsx";
import { useExportPlayersState } from "./useExportPlayersState.ts";

const useIntro = () => {
	const { season, startingSeason } = useLocal(["season", "startingSeason"]);
	return [
		copy.exportPlayers.intro,
		...(season > startingSeason ? [copy.exportPlayers.seasonMenu] : []),
		copy.exportPlayers.seasons,
	].join(" ");
};

const SeasonPicker = ({ season }: { season: number }) => {
	const { season: current, startingSeason } = useLocal([
		"season",
		"startingSeason",
	]);
	return current > startingSeason ? (
		<SeasonSelect
			value={season}
			onChange={(next) => navigateLeague(["export_players", next])}
		/>
	) : null;
};

const ExportPlayers = (view: View<"exportPlayers">) => {
	const state = useExportPlayersState(view.players, view.season);
	return (
		<Page>
			<PageHeader
				title={copy.exportPlayers.title}
				meta={useIntro()}
				actions={
					<>
						<SeasonPicker season={view.season} />
						<ImportExportLinks current="export_players" />
					</>
				}
			/>
			<Grid>
				<Available view={view} state={state} />
				<Chosen season={view.season} state={state} />
			</Grid>
		</Page>
	);
};

export default ExportPlayers;
