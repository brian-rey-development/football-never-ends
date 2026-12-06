import { useState } from "react";
import { GAME_ACRONYM } from "../../../common/constants.ts";
import { copy, fill } from "../../copy.ts";
import { downloadFile } from "../../util/downloadFile.ts";
import { toWorker } from "../../util/toWorker.ts";

export type Grouping = "averages" | "games";

type Season = number | "all";

type Status = { type: "exporting" } | { type: "error"; message: string };

const ALL_SEASONS = "all";

export const GROUPINGS: { id: Grouping; label: string }[] = [
	{ id: "averages", label: copy.exportStats.seasonAverages },
];

const WORKER_CALL = {
	averages: "exportPlayerAveragesCsv",
	games: "exportPlayerGamesCsv",
} as const;

const FILE_PART = {
	averages: "Average_Stats",
	games: "Game_Stats",
} as const;

const filenameOf = (leagueName: string, season: Season, grouping: Grouping) => {
	const league = leagueName.replaceAll(/[^\da-z]/gi, "_");
	const span = season === ALL_SEASONS ? "seasons" : "season";
	return `${GAME_ACRONYM}_${league}_${season}_${span}_${FILE_PART[grouping]}.csv`;
};

const seasonOf = (value: string): Season =>
	value === ALL_SEASONS ? ALL_SEASONS : Number.parseInt(value);

// The two choices of the export form and the download they start
export const useExportStatsState = () => {
	const [grouping, setGrouping] = useState<Grouping>("averages");
	const [season, setSeason] = useState(ALL_SEASONS);
	const [status, setStatus] = useState<Status | undefined>();

	const submit = async () => {
		setStatus({ type: "exporting" });
		const chosen = seasonOf(season);
		try {
			const [data, leagueName] = await Promise.all([
				toWorker("main", WORKER_CALL[grouping], chosen),
				toWorker("main", "getLeagueName", undefined),
			]);
			downloadFile(filenameOf(leagueName, chosen, grouping), data, "text/csv");
			setStatus(undefined);
		} catch (error) {
			setStatus({
				type: "error",
				message: fill(copy.exportStats.error, { message: error.message }),
			});
		}
	};

	return {
		grouping,
		season,
		exporting: status?.type === "exporting",
		error: status?.type === "error" ? status.message : undefined,
		pickGrouping: (value: string) => {
			const next = GROUPINGS.find(({ id }) => id === value);
			if (next) {
				setGrouping(next.id);
				setStatus(undefined);
			}
		},
		pickSeason: (value: string) => {
			setSeason(value);
			setStatus(undefined);
		},
		submit,
	};
};

export type ExportStatsState = ReturnType<typeof useExportStatsState>;
