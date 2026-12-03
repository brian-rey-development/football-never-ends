import { toolPage } from "../components/ToolFrame.tsx";
import { copy, fill } from "../copy.ts";
import { useEffect, useState } from "react";
import { scoutedOvrCell, scoutedPotCell } from "../../common/ratingRange.ts";
import { PLAYER } from "../../common/constants.ts";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import { getCols } from "../util/getCols.ts";
import { useLocal } from "../util/local.ts";
import { DataTable } from "../components/DataTable/index.tsx";
import { MoreLinks } from "../components/MoreLinks.tsx";
import type { View } from "@fne/contract";
import { wrappedPlayerNameLabels } from "../components/PlayerNameLabels.tsx";
import { wrappedTeamAbbrevLink } from "../components/TeamAbbrevLink.tsx";
import type { DataTableRow } from "../components/DataTable/index.tsx";
import { useSelectedRows } from "../components/DataTable/useBulkSelectRows.ts";
import { ActionButton } from "../components/ActionButton.tsx";
import { wrappedActionCell } from "../components/wrappedActionCell.ts";
import { exportPlayers } from "../util/exportPlayers.ts";

const ExportPlayers = ({ players, season }: View<"exportPlayers">) => {
	const {
		challengeNoRatings,
		season: currentSeason,
		startingSeason,
	} = useLocal(["challengeNoRatings", "season", "startingSeason"]);
	const multipleSeasons = currentSeason > startingSeason;

	const [exporting, setExporting] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string | undefined>();
	const [selected, setSelected] = useState<
		{
			p: (typeof players)[number];
			season: number;
		}[]
	>([]);

	useTitleBar({
		hideBar: true,
		title: copy.exportPlayers.title,
		dropdown: {
			fields: [{ key: "season", options: { type: "seasons" }, value: season }],
			view: "exportPlayers",
		},
	});

	const selectedRows = useSelectedRows<"player">();
	const selectedRows2 = useSelectedRows<"player">();

	// When we switch to a new season of players, clear any checkboxes because some might not exist in the new season
	// clearSelectedRows is for eslint
	const clearSelectedRows = selectedRows.clear;
	useEffect(() => {
		clearSelectedRows();
	}, [season, clearSelectedRows]);

	const cols = getCols(["Name", "Pos", "Age", "Team", "Ovr", "Pot", ""], {
		Name: {
			width: "100%",
		},
	});

	const cols2 = getCols(["#", "Name", "Pos", "Age", "Team", "Ovr", "Pot", ""], {
		Name: {
			width: "100%",
		},
	});

	const commonRows = (p: (typeof players)[number]) => {
		const showRatings = !challengeNoRatings || p.tid === PLAYER.RETIRED;

		return [
			wrappedPlayerNameLabels({
				injury: p.injury,
				jerseyNumber: p.jerseyNumber,
				pid: p.pid,
				season,
				skills: p.ratings.skills,
				defaultWatch: p.watch,
				firstName: p.firstName,
				firstNameShort: p.firstNameShort,
				lastName: p.lastName,
			}),
			p.ratings.pos,
			p.age,
			wrappedTeamAbbrevLink({ tid: p.tid, abbrev: p.abbrev, season }),
			showRatings ? scoutedOvrCell(p.ratings) : null,
			showRatings ? scoutedPotCell(p.ratings) : null,
		];
	};

	const selectedPids = new Set(selected.map(({ p }) => p.pid));

	const rows: DataTableRow<"player">[] = players.map((p) => {
		return {
			key: p.pid,
			metadata: {
				type: "player",
				pid: p.pid,
				season,
				playoffs: "regularSeason",
			},
			data: [
				...commonRows(p),
				wrappedActionCell(
					<button
						className="btn btn-xs btn-primary"
						disabled={exporting || selectedPids.has(p.pid)}
						onClick={() => {
							setSelected([...selected, { p, season }]);
							selectedRows.delete(p.pid);
						}}
						title={copy.exportPlayers.addTip}
					>
						{copy.exportPlayers.add}
					</button>,
				),
			],
		};
	});

	const rows2: DataTableRow<"player">[] = selected.map(({ p }, i) => {
		return {
			key: p.pid,
			metadata: {
				type: "player",
				pid: p.pid,
				season,
				playoffs: "regularSeason",
			},
			data: [
				i + 1,
				...commonRows(p),
				wrappedActionCell(
					<button
						className="btn btn-xs btn-primary"
						disabled={exporting}
						onClick={() => {
							setSelected(selected.filter((row) => row.p.pid !== p.pid));
						}}
						title={copy.exportPlayers.removeTip}
					>
						{copy.exportPlayers.remove}
					</button>,
				),
			],
		};
	});

	return (
		<>
			<MoreLinks type="importExport" page="export_players" />

			<p>{copy.exportPlayers.intro}</p>
			{multipleSeasons ? <p>{copy.exportPlayers.seasonMenu}</p> : null}
			<p>{copy.exportPlayers.seasons}</p>

			<div className="row">
				<div className="col-12 col-lg-6">
					<div className="clearfix">
						<DataTable
							cols={cols}
							defaultSort={[0, "asc"]}
							defaultStickyCols={window.mobile ? 0 : 1}
							name="ExportPlayers"
							pagination
							rows={rows}
							controlledSelectedRows={selectedRows}
							alwaysShowBulkSelectRows
							disableBulkSelectKeys={selectedPids}
						/>
					</div>
					<div className="my-3">
						<button
							className="btn btn-secondary"
							onClick={() => {
								const currentSelectedPids = new Set(
									selected.map((row) => row.p.pid),
								);
								const newSelectedPids = new Set(
									Array.from(selectedRows.map.values())
										.filter((p) => !currentSelectedPids.has(p.pid))
										.map((p) => p.pid),
								);
								setSelected([
									...selected,
									...players
										.filter((p) => newSelectedPids.has(p.pid))
										.map((p) => ({ p, season })),
								]);
								selectedRows.clear();
							}}
							disabled={selectedRows.map.size === 0 || exporting}
						>
							{fill(
								selectedRows.map.size === 1
									? copy.exportPlayers.addSelected
									: copy.exportPlayers.addSelectedPlural,
								{ count: helpers.numberWithCommas(selectedRows.map.size) },
							)}
						</button>
					</div>
				</div>
				<div className="col-12 col-lg-6">
					{rows2.length === 0 ? (
						<p>{copy.exportPlayers.none}</p>
					) : (
						<>
							<div className="clearfix">
								<DataTable
									cols={cols2}
									defaultSort={[0, "asc"]}
									defaultStickyCols={window.mobile ? 0 : 1}
									name="ExportPlayers2"
									pagination
									rows={rows2}
									controlledSelectedRows={selectedRows2}
									alwaysShowBulkSelectRows
								/>
							</div>

							<div className="my-3 d-flex align-items-center gap-2">
								<ActionButton
									disabled={selectedPids.size === 0}
									onClick={async () => {
										setExporting(true);
										setErrorMessage(undefined);

										try {
											await exportPlayers(
												new Map(
													selected.map((info) => {
														return [info.p.pid, info.season];
													}),
												),
											);
										} catch (error) {
											console.error(error);
											setErrorMessage(error.message);
										}

										setExporting(false);
									}}
									processing={exporting}
									processingText={copy.exportPlayers.exporting}
									size="lg"
									variant="primary"
								>
									<span className="d-sm-none">{copy.exportPlayers.export}</span>
									<span className="d-none d-sm-inline">
										{fill(
											selected.length === 1
												? copy.exportPlayers.exportCount
												: copy.exportPlayers.exportCountPlural,
											{ count: selected.length },
										)}
									</span>
								</ActionButton>
								<button
									className="btn btn-secondary"
									onClick={() => {
										setSelected([]);
									}}
									title={copy.exportPlayers.clearTip}
									disabled={exporting || selectedPids.size === 0}
								>
									{copy.exportPlayers.clear}
								</button>
								<button
									className="btn btn-secondary"
									onClick={() => {
										const pidsToRemove = new Set(
											Array.from(selectedRows2.map.values()).map((p) => p.pid),
										);
										setSelected(
											selected.filter((p) => !pidsToRemove.has(p.p.pid)),
										);
										selectedRows2.deleteAll(pidsToRemove);
									}}
									disabled={selectedRows2.map.size === 0 || exporting}
								>
									<span className="d-sm-none">
										{copy.exportPlayers.removeSelected}
									</span>
									<span className="d-none d-sm-inline">
										{fill(
											selectedRows2.map.size === 1
												? copy.exportPlayers.removeSelectedCount
												: copy.exportPlayers.removeSelectedCountPlural,
											{
												count: helpers.numberWithCommas(selectedRows2.map.size),
											},
										)}
									</span>
								</button>
							</div>

							{errorMessage ? (
								<div>
									<div className="alert alert-danger d-inline-block mb-0">
										{fill(copy.exportPlayers.error, { message: errorMessage })}
									</div>
								</div>
							) : null}
						</>
					)}
				</div>
			</div>
		</>
	);
};

export default toolPage(ExportPlayers, {
	context: "Import and export",
	title: copy.exportPlayers.title,
	details: [copy.exportPlayers.details],
});
