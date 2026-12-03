import { useCallback, type ChangeEvent, type Dispatch } from "react";
import { copy, fill } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { validateAndParseScheduleCSV } from "./scheduleCsv.ts";
import type { Schedule, ScheduleAction, Team } from "./types.ts";

const importCsvText = (
	csvText: string,
	schedule: Schedule,
	teams: Team[],
	maxDayAlreadyPlayed: number,
	dispatch: Dispatch<ScheduleAction>,
) => {
	try {
		const uploaded = validateAndParseScheduleCSV(
			csvText,
			teams,
			maxDayAlreadyPlayed,
		);
		const completed = schedule.filter((g) => g.type === "completed");
		dispatch({
			type: "resetSchedule",
			schedule: [...completed, ...uploaded],
			dirty: true,
		});
		showNotification({
			type: "success",
			text: fill(copy.scheduleEditor.imported, {
				count: uploaded.length,
			}),
		});
	} catch (error) {
		showNotification({
			type: "error",
			text: error.message,
		});
	}
};

export const useCsvImport = (
	schedule: Schedule,
	teams: Team[],
	maxDayAlreadyPlayed: number,
	dispatch: Dispatch<ScheduleAction>,
) =>
	useCallback(
		(event: ChangeEvent<HTMLInputElement>) => {
			const file = event.target.files?.[0];
			if (!file) {
				return;
			}

			const reader = new FileReader();
			reader.readAsText(file);

			reader.onload = (e) => {
				const csvText = e.target?.result as string;
				importCsvText(csvText, schedule, teams, maxDayAlreadyPlayed, dispatch);
			};

			reader.onerror = () => {
				showNotification({
					type: "error",
					text: copy.scheduleEditor.csvFailed,
				});
			};
		},
		[dispatch, maxDayAlreadyPlayed, schedule, teams],
	);
