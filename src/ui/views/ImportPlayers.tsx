import { toolPage } from "../components/ToolFrame.tsx";
import { copy, fill } from "../copy.ts";
import { richInline } from "../util/richText.tsx";
import { useState, type ChangeEvent } from "react";
import { PLAYER, PHASE } from "../../common/constants.ts";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import { toWorker } from "../util/toWorker.ts";
import { getCols } from "../util/getCols.ts";
import { useLocal } from "../util/local.ts";
import { DataTable } from "../components/DataTable/index.tsx";
import { MoreLinks } from "../components/MoreLinks.tsx";
import { wrappedPlayerNameLabels } from "../components/PlayerNameLabels.tsx";
import { orderBy } from "../../common/utils.ts";
import { last } from "@fne/kernel";
import { useSelectedRows } from "../components/DataTable/useBulkSelectRows.ts";
import type { DataTableRow } from "../components/DataTable/index.tsx";
import { CurrencyInputGroup } from "../components/CurrencyInputGroup.tsx";
import useLocalStorageState from "use-local-storage-state";
import { LeagueFileUpload } from "../components/LeagueFileUpload.tsx";
import { ActionButton } from "../components/ActionButton.tsx";
import {
	getContractAmount,
	getContractExp,
	getCurrentContract,
	getNearestContractAmount,
} from "../../common/contracts.ts";
import type { Contract } from "../../common/types/contract.ts";
import type { Player } from "../../common/types/player.ts";
import { wrappedActionCell } from "../components/wrappedActionCell.ts";

// For a player from a player export, the contract he had in some season, to use as the default when importing him. undefined if unknown.
const getExportedPlayerContract = (
	p: {
		contractDemand?: { amount: number; exp: number };
		contracts?: Contract[];
		ratings: { season: number }[];
		tid: number;
	},
	season: number,
): { amount: number; exp: number | undefined } | undefined => {
	const latestSeason = p.ratings.at(-1)?.season === season;

	if (latestSeason) {
		if (p.contractDemand) {
			return p.contractDemand;
		}

		const currentContract = getCurrentContract({
			contracts: p.contracts ?? [],
			tid: p.tid,
		});
		if (currentContract) {
			return {
				amount: getNearestContractAmount(currentContract, season),
				exp: getContractExp(currentContract),
			};
		}
	}

	const contract = p.contracts?.findLast(
		(contract) => getContractAmount(contract, season) !== undefined,
	);
	if (contract) {
		return {
			amount: getContractAmount(contract, season)!,
			exp: undefined,
		};
	}
};

const ImportPlayersInner = ({ real }: { real: boolean }) => {
	const {
		challengeNoRatings,
		godMode,
		phase,
		season: currentSeason,
		teamInfoCache,
	} = useLocal([
		"challengeNoRatings",
		"godMode",
		"phase",
		"season",
		"teamInfoCache",
	]);

	const [status, setStatus] = useState<
		undefined | "loading" | "loadingReal" | "importing" | "success"
	>();
	const [errorMessage, setErrorMessage] = useState<string | undefined>();
	const [players, setPlayers] = useState<
		{
			p: Player;
			contractAmount: string;
			contractExp: string;
			draftYear: string;
			season: number;
			seasonOffset: number;
			tid: number;
		}[]
	>([]);
	const [includeStats, setIncludeStats] = useLocalStorageState(
		"importIncludeStats",
		{
			defaultValue: true,
		},
	);

	const teams = [
		{
			tid: PLAYER.UNDRAFTED,
			name: copy.importPlayers.draftProspect,
		},
		{
			tid: PLAYER.FREE_AGENT,
			name: copy.importPlayers.freeAgent,
		},
		...orderBy(
			teamInfoCache
				.map((t, i) => ({
					tid: i,
					name: `${t.region} ${t.name}`,
					disabled: t.disabled,
				}))
				.filter((t) => !t.disabled),
			["name", "tid"],
		),
	];

	const selectedRows = useSelectedRows<"row">();

	const links = (
		<MoreLinks
			type="importExport"
			page={real ? "import_players_real" : "import_players"}
		/>
	);

	if (!godMode) {
		return (
			<>
				{links}
				<p>
					{richInline(copy.importPlayers.godModeOnly, {
						link: (
							<a href={helpers.leagueUrl(["god_mode"])}>
								{copy.importPlayers.godModeLink}
							</a>
						),
					})}
				</p>
			</>
		);
	}

	const cols = getCols(
		["#", "Name", "", "Pos", "Ovr", "Pot", "Age", "Team", "Contract", "Exp"],
		{
			Name: {
				width: "100%",
			},
			"": {
				width: "1%",
			},
		},
	);

	const handleChange =
		(
			name: "age" | "contractAmount" | "contractExp" | "draftYear" | "tid",
			index: number,
		) =>
		(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
			const player = {
				...players[index]!,
			};

			if (name === "age") {
				player.season = Number.parseInt(event.target.value);
			} else if (name === "tid") {
				player.tid = Number.parseInt(event.target.value);
			} else {
				player[name] = event.target.value;
			}

			const newPlayers = [...players];
			newPlayers[index] = player;

			setPlayers(newPlayers);
		};

	const disableButtons = status !== undefined && status !== "success";

	const metadata: DataTableRow<"row">["metadata"] = {
		type: "row",
	};

	const rows: DataTableRow<"row">[] = players.map((player, i) => {
		const {
			p,
			contractAmount,
			contractExp,
			draftYear,
			season,
			seasonOffset,
			tid,
		} = player;

		const showRatings = !challengeNoRatings;

		// const abbrev = helpers.getAbbrev(tid, teamInfoCache);

		const ratings =
			p.ratings.findLast((pr) => pr.season + seasonOffset === season) ??
			last(p.ratings);

		const ratingsSeasons: number[] = Array.from(
			new Set(p.ratings.map((pr) => pr.season)),
		);

		const ages: {
			season: number;
			age: number;
		}[] = ratingsSeasons.map((ratingsSeason) => {
			return {
				season: ratingsSeason + seasonOffset,
				age: ratingsSeason - p.born.year,
			};
		});

		const ageRow = ages.find((row) => row.season === season);
		const age = ageRow ? ageRow.age : 0;

		return {
			key: i,
			metadata,
			data: [
				i + 1,
				wrappedPlayerNameLabels({
					injury: p.injury,
					skills: ratings.skills,
					firstName: p.firstName,
					lastName: p.lastName,
				}),
				wrappedActionCell(
					<button
						className="btn btn-secondary btn-sm"
						disabled={disableButtons}
						onClick={() => {
							const newPlayers = [...players];
							newPlayers.splice(i, 0, helpers.deepCopy(player));
							setPlayers(newPlayers);

							// Hacky! We're using row index as the primary key for the bulkSelect checkboxes, so we need to adjust that
							const checked = [];
							for (const key of selectedRows.map.keys()) {
								let newKey = key as number;
								if (newKey > i) {
									newKey += 1;
								}
								checked.push({ key: newKey, metadata });
							}

							// If cloned row was checked, check the clone too
							if (selectedRows.map.has(i)) {
								checked.push({ key: i + 1, metadata });
							}

							selectedRows.clear();
							selectedRows.setAll(checked);
						}}
					>
						{copy.importPlayers.clone}
					</button>,
				),
				ratings.pos,
				showRatings ? ratings.ovr : null,
				showRatings ? ratings.pot : null,
				{
					value: (
						<select
							className="form-select"
							onChange={handleChange("age", i)}
							style={{ minWidth: 60 }}
							value={season}
						>
							{ages.map(({ season, age }) => {
								return (
									<option key={season} value={season}>
										{age}
									</option>
								);
							})}
						</select>
					),
					searchValue: undefined,
					sortValue: age,
				},
				{
					value: (
						<div className="d-flex" style={{ minWidth: 200 }}>
							<select
								className="form-select"
								onChange={handleChange("tid", i)}
								value={tid}
							>
								{teams.map(({ tid, name }) => {
									return (
										<option key={tid} value={tid}>
											{name}
										</option>
									);
								})}
							</select>
							{tid === PLAYER.UNDRAFTED ? (
								<input
									type="text"
									className="form-control"
									onChange={handleChange("draftYear", i)}
									style={{ width: 60 }}
									value={draftYear}
								/>
							) : null}
						</div>
					),
					searchValue: undefined,
					sortValue: tid,
				},
				tid >= PLAYER.FREE_AGENT
					? {
							value: (
								<CurrencyInputGroup displayUnit="M" style={{ minWidth: 180 }}>
									<input
										type="text"
										className="form-control"
										onChange={handleChange("contractAmount", i)}
										value={contractAmount}
									/>
								</CurrencyInputGroup>
							),
							searchValue: undefined,
							sortValue: contractAmount,
						}
					: wrappedActionCell(<div style={{ minWidth: 180 }} />),
				tid >= PLAYER.FREE_AGENT
					? {
							value: (
								<input
									type="text"
									className="form-control"
									onChange={handleChange("contractExp", i)}
									style={{ minWidth: 60 }}
									value={contractExp}
								/>
							),
							searchValue: undefined,
							sortValue: Number.parseInt(contractExp),
						}
					: wrappedActionCell(<div style={{ minWidth: 60 }} />),
			],
		};
	});

	return (
		<>
			{links}

			{!real ? (
				<>
					<p>{copy.importPlayers.intro}</p>

					<LeagueFileUpload
						disabled={disableButtons}
						includePlayersInBasicInfo
						onLoading={() => {
							setStatus("loading");
						}}
						onDone={(output) => {
							setStatus(undefined);

							if (output instanceof Error) {
								return;
							}

							const leagueFile = output.basicInfo;

							// Rows of a player export file, which the worker does not validate
							const rawPlayers = (leagueFile.players ?? []) as (Player & {
								exportedSeason?: number;
							})[];

							const players = rawPlayers.map((p) => {
								const exportedSeason: number | undefined =
									typeof p.exportedSeason === "number"
										? p.exportedSeason
										: undefined;

								const season =
									exportedSeason !== undefined
										? exportedSeason
										: p.ratings.at(-1)!.season;

								let tid;
								if (
									Array.isArray(p.stats) &&
									p.stats.length > 0 &&
									exportedSeason !== undefined
								) {
									for (let i = p.stats.length - 1; i >= 0; i--) {
										const ps = p.stats[i]!;
										if (ps.season === p.exportedSeason) {
											if (
												ps.tid < teamInfoCache.length &&
												!teamInfoCache[ps.tid]?.disabled
											) {
												tid = ps.tid;
											}
											break;
										}
									}
								}
								if (typeof tid !== "number") {
									tid = p.tid;
								}

								if (
									tid < PLAYER.UNDRAFTED ||
									tid >= teamInfoCache.length ||
									(tid >= 0 && teamInfoCache[tid]!.disabled)
								) {
									tid = PLAYER.FREE_AGENT;
								}

								let contractAmount = 1;
								let contractExp = season + 1;
								const exportedContract = getExportedPlayerContract(p, season);
								if (exportedContract) {
									contractAmount = exportedContract.amount / 1000;
									if (exportedContract.exp !== undefined) {
										contractExp = exportedContract.exp;
									}
								}

								const seasonOffset = currentSeason - season;

								return {
									p,
									checked: false,
									contractAmount: String(contractAmount),
									contractExp: String(contractExp + seasonOffset),
									draftYear: String(
										currentSeason + (phase >= PHASE.DRAFT ? 1 : 0),
									),
									season: season + seasonOffset,
									seasonOffset,
									tid,
								};
							});

							selectedRows.clear();
							setPlayers(players);
						}}
					/>
				</>
			) : null}

			{rows.length > 0 ? (
				<>
					<DataTable
						cols={cols}
						defaultSort={[0, "asc"]}
						defaultStickyCols={window.mobile ? 0 : 2}
						name="ImportPlayers"
						pagination
						rows={rows}
						controlledSelectedRows={selectedRows}
						alwaysShowBulkSelectRows
					/>

					<div className="form-check mt-3">
						<label className="form-check-label">
							<input
								className="form-check-input"
								onChange={() => {
									setIncludeStats((value) => !value);
								}}
								type="checkbox"
								checked={includeStats}
							/>
							{copy.importPlayers.includeStats}
						</label>
					</div>

					<ActionButton
						className="my-3"
						disabled={disableButtons || selectedRows.map.size === 0}
						onClick={async () => {
							setStatus("importing");
							setErrorMessage(undefined);

							try {
								await toWorker("main", "importPlayers", {
									includeStats,
									players: players.filter((p, i) => selectedRows.map.has(i)),
								});
								setStatus("success");
							} catch (error) {
								console.error(error);
								setErrorMessage(error.message);
								setStatus(undefined);
							}
						}}
						processing={status === "importing"}
						processingText={copy.importPlayers.importing}
						size="lg"
						variant="primary"
					>
						{fill(
							selectedRows.map.size === 1
								? copy.importPlayers.import
								: copy.importPlayers.importPlural,
							{ count: selectedRows.map.size },
						)}
					</ActionButton>

					{status === "success" ? (
						<div>
							<div className="alert alert-success d-inline-block mb-0">
								{copy.importPlayers.success}
							</div>
						</div>
					) : null}

					{errorMessage ? (
						<div>
							<div className="alert alert-danger d-inline-block mb-0">
								{fill(copy.importPlayers.error, { message: errorMessage })}
							</div>
						</div>
					) : null}
				</>
			) : null}
		</>
	);
};

const ImportPlayers = () => {
	useTitleBar({
		hideBar: true,
		title: copy.importPlayers.title,
	});

	return <ImportPlayersInner real={false} />;
};

export default toolPage(ImportPlayers, {
	context: "Import and export",
	title: copy.importPlayers.title,
	details: [copy.importPlayers.details],
});
