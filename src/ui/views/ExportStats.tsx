import { toolPage } from "../components/ToolFrame.tsx";
import { copy, fill } from "../copy.ts";
import { richInline } from "../util/richText.tsx";
import { type SubmitEvent, useCallback, useState } from "react";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { toWorker } from "../util/toWorker.ts";
import type { View } from "@fne/contract";
import { GAME_ACRONYM } from "../../common/constants.ts";
import { ActionButton } from "../components/ActionButton.tsx";
import { downloadFile } from "../util/downloadFile.ts";

const genFilename = (
	leagueName: string,
	season: number | "all",
	grouping: "averages" | "games",
) => {
	const filename = `${GAME_ACRONYM}_${leagueName.replaceAll(
		/[^\da-z]/gi,
		"_",
	)}_${season}_${season === "all" ? "seasons" : "season"}_${
		grouping === "averages" ? "Average_Stats" : "Game_Stats"
	}`;

	return `${filename}.csv`;
};

type Status = { type: "exporting" } | { type: "error"; message: string };

const ExportStats = ({ seasons }: View<"exportStats">) => {
	const [status, setStatus] = useState<Status | undefined>();

	const handleSubmit = useCallback(async (event: SubmitEvent) => {
		event.preventDefault();

		setStatus({ type: "exporting" });

		// Get array of object stores to export
		const selectEls = event.target.getElementsByTagName("select");
		const grouping = selectEls[0]!.value;
		const season =
			selectEls[1]!.value === "all"
				? "all"
				: Number.parseInt(selectEls[1]!.value);

		let csvPromise;
		if (grouping === "averages") {
			csvPromise = toWorker("main", "exportPlayerAveragesCsv", season);
		} else if (grouping === "games") {
			csvPromise = toWorker("main", "exportPlayerGamesCsv", season);
		} else {
			setStatus({ type: "error", message: copy.exportStats.invalidGrouping });
			return;
		}

		try {
			const [data, leagueName] = await Promise.all([
				csvPromise,
				toWorker("main", "getLeagueName", undefined),
			]);

			const filename = genFilename(leagueName, season, grouping);

			downloadFile(filename, data, "text/csv");

			setStatus(undefined);
		} catch (error) {
			setStatus({
				type: "error",
				message: fill(copy.exportStats.error, { message: error.message }),
			});
		}
	}, []);

	const resetState = useCallback(() => {
		setStatus(undefined);
	}, []);

	useTitleBar({
		hideBar: true,
		title: copy.exportStats.title,
	});

	return (
		<>
			<p>
				{richInline(copy.exportStats.intro, {
					link: (
						<a href="http://www.libreoffice.org/">
							{copy.exportStats.libreOffice}
						</a>
					),
				})}
			</p>

			<h2>{copy.exportStats.playerStats}</h2>

			<form className="row gx-2" onSubmit={handleSubmit}>
				<div className="col-auto">
					<select className="form-select" onChange={resetState}>
						<option value="averages">{copy.exportStats.seasonAverages}</option>
					</select>
				</div>
				<div className="col-auto">
					<select className="form-select" onChange={resetState}>
						{seasons.map((s) => {
							return (
								<option key={s.key} value={s.key}>
									{s.val}
								</option>
							);
						})}
					</select>
				</div>
				<div className="col-auto">
					<ActionButton type="submit" processing={status?.type === "exporting"}>
						{copy.exportStats.submit}
					</ActionButton>
				</div>
			</form>

			{status?.type === "error" ? (
				<p className="mt-3 text-danger">{status.message}</p>
			) : null}
		</>
	);
};

export default toolPage(ExportStats, {
	context: "Import and export",
	title: copy.exportStats.title,
	details: [copy.exportStats.details],
});
