import { copy, fill } from "../../copy.ts";
import { useState, type ChangeEvent } from "react";
import { JerseyNumber } from "../../components/JerseyNumber.tsx";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { View } from "@fne/contract";
import { PLAYER } from "../../../common/constants.ts";
import clsx from "clsx";
import useLocalStorageState from "use-local-storage-state";
import { orderBy } from "../../../common/utils.ts";
import HideableSection from "../../components/HideableSection.tsx";
import { confirm } from "../../util/confirm.tsx";

const PAGE_SIZE = 12;

const RetiredJerseyNumbers = ({
	godMode,
	players,
	retiredJerseyNumbers,
	season,
	tid,
	userTid,
	bare,
}: Pick<View<"teamHistory">, "players" | "retiredJerseyNumbers" | "tid"> & {
	bare?: boolean;
	godMode: boolean;
	season: number;
	userTid: number;
}) => {
	const [page, setPage] = useState(0);

	type JeresySortKey =
		| "jerseyRetirementYear"
		| "lastSeasonWithTeam"
		| "jerseyNumber"
		| "name";
	const [jerseySortKey, setJerseySortKey] = useLocalStorageState<JeresySortKey>(
		"jerseySortKey",
		{
			defaultValue: "jerseyRetirementYear",
		},
	);
	const [jerseySortDirection, setJerseySortDirection] = useLocalStorageState<
		"asc" | "desc"
	>("jerseySortDirection", {
		defaultValue: "asc",
	});

	const [editing, setEditing] = useState<
		| {
				type: "edit";
				index: number;
				number: string;
				seasonRetired: string;
				seasonTeamInfo: string;
				linkToPlayer: "yes" | "no";
				pid: string;
				text: string;
		  }
		| {
				type: "add";
				number: string;
				seasonRetired: string;
				seasonTeamInfo: string;
				linkToPlayer: "yes" | "no";
				pid: string;
				text: string;
		  }
		| undefined
	>();

	const sortedPlayers = orderBy(
		players.filter((p) => p.tid === PLAYER.RETIRED),
		["lastName", "firstName"],
	);

	if (editing) {
		const editingPidInt = Number.parseInt(editing.pid);
		const playerSelectValue = sortedPlayers.some((p) => p.pid === editingPidInt)
			? editing.pid
			: "other";

		const handleChange =
			(field: string) =>
			(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
				setEditing({
					...editing,
					[field]: event.target.value,
				});
			};

		return (
			<form
				className="mb-3"
				onSubmit={async (event) => {
					event.preventDefault();

					try {
						await toWorker("main", "retiredJerseyNumberUpsert", {
							tid,
							i: editing.type === "edit" ? editing.index : undefined,
							info: {
								number: editing.number,
								seasonRetired: Number.parseInt(editing.seasonRetired),
								seasonTeamInfo: Number.parseInt(editing.seasonTeamInfo),
								pid:
									editing.linkToPlayer === "yes"
										? Number.parseInt(editing.pid)
										: undefined,
								text: editing.text,
							},
						});

						setEditing(undefined);
					} catch (error) {
						showNotification({
							type: "error",
							text: error.message,
							persistent: true,
						});
					}
				}}
			>
				<h2>
					{editing.type === "add"
						? copy.teamHistory.retiredJerseys.add
						: copy.teamHistory.retiredJerseys.edit}
				</h2>
				<div className="row">
					<div className="col-lg-6">
						<div className="mb-3">
							<label className="form-label" htmlFor="rjn-number">
								{copy.teamHistory.retiredJerseys.fields.number}
							</label>
							<input
								type="text"
								className="form-control"
								id="rjn-number"
								value={editing.number}
								onChange={handleChange("number")}
							/>
						</div>
						<div className="mb-3">
							<label className="form-label" htmlFor="rjn-seasonRetired">
								{copy.teamHistory.retiredJerseys.fields.seasonRetired}
							</label>
							<input
								type="text"
								className="form-control"
								id="rjn-seasonRetired"
								value={editing.seasonRetired}
								onChange={handleChange("seasonRetired")}
							/>
						</div>
						<div className="mb-3">
							<label className="form-label" htmlFor="rjn-seasonTeamInfo">
								{copy.teamHistory.retiredJerseys.fields.seasonTeamInfo}
							</label>
							<input
								type="text"
								className="form-control"
								id="rjn-seasonTeamInfo"
								value={editing.seasonTeamInfo}
								onChange={handleChange("seasonTeamInfo")}
							/>
							<span className="form-text text-body-secondary">
								{copy.teamHistory.retiredJerseys.fields.seasonTeamInfoHelp}
							</span>
						</div>
						<div className="mb-3">
							<label className="form-label" htmlFor="rjn-text">
								{copy.teamHistory.retiredJerseys.fields.text}
							</label>
							<input
								type="text"
								className="form-control"
								id="rjn-text"
								value={editing.text}
								onChange={handleChange("text")}
							/>
						</div>
					</div>
					<div className="col-lg-6">
						<div className="mb-3">
							<label className="form-label" htmlFor="rjn-link">
								{copy.teamHistory.retiredJerseys.fields.linkToPlayer}
							</label>
							<select
								className="form-select"
								id="rjn-link"
								value={editing.linkToPlayer}
								onChange={handleChange("linkToPlayer")}
							>
								<option value="yes">
									{copy.teamHistory.retiredJerseys.yes}
								</option>
								<option value="no">{copy.teamHistory.retiredJerseys.no}</option>
							</select>
						</div>

						{editing.linkToPlayer === "yes" ? (
							<>
								<p>{copy.teamHistory.retiredJerseys.linkHelp}</p>
								<div className="mb-3">
									<label className="form-label" htmlFor="rjn-player-select">
										{copy.teamHistory.retiredJerseys.fields.selectPlayer}
									</label>
									<select
										className="form-select"
										id="rjn-player-select"
										value={playerSelectValue}
										onChange={(event) => {
											if (event.target.value !== "other") {
												handleChange("pid")(event);
											}
										}}
									>
										{sortedPlayers.map((p) => (
											<option key={p.pid} value={p.pid}>
												{p.firstName} {p.lastName}
											</option>
										))}
										<option value="other">
											{copy.teamHistory.retiredJerseys.other}
										</option>
									</select>
								</div>
								<div className="mb-3">
									<label className="form-label" htmlFor="rjn-pid">
										{copy.teamHistory.retiredJerseys.fields.playerId}
									</label>
									<input
										type="text"
										className="form-control"
										id="rjn-pid"
										value={editing.pid}
										onChange={handleChange("pid")}
									/>
								</div>
							</>
						) : null}
					</div>
				</div>
				<button type="submit" className="btn btn-primary me-2">
					{copy.teamHistory.retiredJerseys.save}
				</button>
				<button
					type="button"
					className="btn btn-secondary"
					onClick={() => {
						setEditing(undefined);
					}}
				>
					{copy.teamHistory.retiredJerseys.cancel}
				</button>
			</form>
		);
	}

	const deleteRetiredJersey = async (i: number) => {
		const row = retiredJerseyNumbers[i];
		if (!row) {
			return;
		}
		const proceed = await confirm(
			fill(copy.teamHistory.retiredJerseys.unretireConfirm, {
				number: row.number,
			}),
			{
				okText: copy.teamHistory.retiredJerseys.unretire,
			},
		);

		if (proceed) {
			await toWorker("main", "retiredJerseyNumberDelete", { tid, i });
		}
	};

	const editRetiredJersey = (i: number) => {
		const row = retiredJerseyNumbers[i];
		if (!row) {
			return;
		}

		setEditing({
			type: "edit",
			index: i,
			number: row.number,
			seasonRetired: String(row.seasonRetired),
			seasonTeamInfo: String(row.seasonTeamInfo),
			linkToPlayer: row.pid === undefined ? "no" : "yes",
			pid: row.pid === undefined ? "" : String(row.pid),
			text: row.text,
		});
	};

	const addRetiredJersey = () => {
		setEditing({
			type: "add",
			number: "",
			seasonRetired: String(season),
			seasonTeamInfo: String(season),
			linkToPlayer: "yes",
			pid: sortedPlayers[0] ? String(sortedPlayers[0].pid) : "",
			text: "",
		});
	};

	if (retiredJerseyNumbers.length <= PAGE_SIZE && page !== 0) {
		setPage(0);
	}

	const pagination = retiredJerseyNumbers.length > PAGE_SIZE;
	const maxPage = Math.ceil(retiredJerseyNumbers.length / PAGE_SIZE) - 1;
	const enablePrevious = pagination && page > 0;
	const enableNext = pagination && page < maxPage;

	const jerseySortOptions: {
		key: JeresySortKey;
		title: string;
	}[] = [
		{
			key: "lastSeasonWithTeam",
			title: copy.teamHistory.retiredJerseys.sortOptions.lastSeasonWithTeam,
		},
		{
			key: "jerseyRetirementYear",
			title: copy.teamHistory.retiredJerseys.sortOptions.jerseyRetirementYear,
		},
		{
			key: "jerseyNumber",
			title: copy.teamHistory.retiredJerseys.sortOptions.jerseyNumber,
		},
		{
			key: "name",
			title: copy.teamHistory.retiredJerseys.sortOptions.name,
		},
	];

	let sortedJerseyNumbers: typeof retiredJerseyNumbers;
	if (jerseySortKey === "name") {
		sortedJerseyNumbers = orderBy(
			retiredJerseyNumbers,
			["lastName", "firstName"],
			jerseySortDirection,
		);
	} else if (jerseySortKey === "jerseyNumber") {
		sortedJerseyNumbers = orderBy(
			retiredJerseyNumbers,
			(row) => Number.parseInt(row.number),
			jerseySortDirection,
		);
	} else if (jerseySortKey === "jerseyRetirementYear") {
		sortedJerseyNumbers = orderBy(
			retiredJerseyNumbers,
			(row) => row.seasonRetired,
			jerseySortDirection,
		);
	} else {
		sortedJerseyNumbers = orderBy(
			retiredJerseyNumbers,
			(row) => row.lastSeasonWithTeam,
			jerseySortDirection,
		);
	}

	let retiredJerseyNumbersToDisplay;
	const indexStart = page * PAGE_SIZE;
	if (pagination) {
		const indexEnd = indexStart + PAGE_SIZE;
		retiredJerseyNumbersToDisplay = sortedJerseyNumbers.slice(
			indexStart,
			indexEnd,
		);
	} else {
		retiredJerseyNumbersToDisplay = sortedJerseyNumbers;
	}

	const showSortOptions = sortedJerseyNumbers.length > 1;
	const sortToggleLabel =
		jerseySortDirection === "asc"
			? copy.teamHistory.retiredJerseys.sortDescending
			: copy.teamHistory.retiredJerseys.sortAscending;

	const findUnsortedIndex = (sortedIndex: number) => {
		const target = sortedJerseyNumbers[indexStart + sortedIndex]!;
		const unsortedIndex = retiredJerseyNumbers.indexOf(target);
		if (unsortedIndex < 0) {
			throw new Error("Should never happen");
		}
		return unsortedIndex;
	};

	const content = (
		<>
			{sortedJerseyNumbers.length === 0 ? (
				<p>{copy.teamHistory.noNumbersRetired}</p>
			) : (
				<div className="row">
					{retiredJerseyNumbersToDisplay.map((row, i) => (
						<div
							key={i}
							className="col-md-6 col-lg-4 d-flex align-items-center mb-3"
						>
							<JerseyNumber
								className="flex-shrink-0"
								number={row.number}
								start={row.seasonRetired}
								end={row.seasonRetired}
								t={row.teamInfo}
							/>
							<div className="ms-3">
								<div>
									{row.pid !== undefined ? (
										<>
											{row.pos ? `${row.pos} ` : null}
											<a href={helpers.leagueUrl(["player", row.pid])}>
												{row.firstName} {row.lastName}
											</a>
											{row.numRings > 0 ? (
												<span
													title={`${row.numRings} ${helpers.plural(
														copy.teamHistory.retiredJerseys.championship,
														row.numRings,
													)}`}
												>
													<span className="ring ms-1" />
													{row.numRings > 1 ? (
														<span className="text-yellow ms-1">
															×{row.numRings}
														</span>
													) : null}
												</span>
											) : null}
											{row.text ? " - " : null}
										</>
									) : null}
									{row.text}
								</div>
								{godMode || tid === userTid ? (
									<>
										<button
											className="btn btn-sm btn-link p-0 border-0"
											onClick={() => {
												editRetiredJersey(findUnsortedIndex(i));
											}}
										>
											{copy.teamHistory.retiredJerseys.editRow}
										</button>{" "}
										|{" "}
										<button
											className="btn btn-sm btn-link p-0 border-0"
											onClick={() => {
												deleteRetiredJersey(findUnsortedIndex(i));
											}}
										>
											{copy.teamHistory.retiredJerseys.deleteRow}
										</button>
									</>
								) : null}
							</div>
						</div>
					))}
				</div>
			)}
			<div
				className={clsx("d-flex", {
					"mb-3": godMode || tid === userTid,
				})}
			>
				{godMode || tid === userTid ? (
					<button className="btn btn-secondary" onClick={addRetiredJersey}>
						{copy.teamHistory.retiredJerseys.add}
					</button>
				) : null}

				{pagination ? (
					<div className="btn-group ms-auto">
						<button
							className="btn btn-light-bordered"
							disabled={!enablePrevious}
							onClick={() => {
								setPage((page) => page - 1);
							}}
						>
							{copy.teamHistory.retiredJerseys.previous}
						</button>
						<button
							className="btn btn-light-bordered"
							disabled={!enableNext}
							onClick={() => {
								setPage((page) => page + 1);
							}}
						>
							{copy.teamHistory.retiredJerseys.next}
						</button>
					</div>
				) : null}
			</div>
		</>
	);

	if (bare) {
		return content;
	}

	return (
		<>
			<HideableSection
				pageName="TeamHistory"
				title={copy.teamHistory.retiredJerseys.sectionTitle}
				renderTitle={(show, hideableSectionButton) => {
					return (
						<div className="d-flex justify-content-between w-100">
							<div className="d-flex">
								<h2 className="mb-0 text-nowrap">
									{copy.teamHistory.retiredJerseys.retiredPrefix}{" "}
									<span className="d-md-none">
										{copy.teamHistory.retiredJerseys.jerseysShort}
									</span>
									<span className="d-none d-md-inline">
										{copy.teamHistory.retiredJerseys.jerseyNumbers}
									</span>
								</h2>
								{hideableSectionButton}
							</div>
							{show && showSortOptions ? (
								<div
									className="input-group input-group-sm ms-2"
									style={{ maxWidth: 250 }}
								>
									<span className="input-group-text">
										{copy.teamHistory.retiredJerseys.sort}
										<span className="d-none d-md-inline">
											&nbsp;{copy.teamHistory.retiredJerseys.sortBy}
										</span>
									</span>
									<select
										className="form-select"
										value={jerseySortKey}
										onChange={(event) => {
											setJerseySortKey(event.target.value as JeresySortKey);
											setPage(0);
										}}
									>
										{jerseySortOptions.map(({ key, title }) => (
											<option key={key} value={key}>
												{title}
											</option>
										))}
									</select>
									<button
										className="btn btn-sm btn-light-bordered"
										onClick={() => {
											setJerseySortDirection(
												jerseySortDirection === "asc" ? "desc" : "asc",
											);
											setPage(0);
										}}
										title={sortToggleLabel}
										aria-label={sortToggleLabel}
									>
										<span
											className={`glyphicon ${
												jerseySortDirection === "asc"
													? "glyphicon-arrow-down"
													: "glyphicon-arrow-up"
											}`}
										/>
									</button>
								</div>
							) : null}
						</div>
					);
				}}
			>
				{content}
			</HideableSection>
		</>
	);
};

export default RetiredJerseyNumbers;
