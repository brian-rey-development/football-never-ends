import { copy, fill } from "../../copy.ts";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { applyRealTeamInfos } from "./applyRealTeamInfos.ts";
import {
	DEFAULT_JERSEY,
	DEFAULT_STADIUM_CAPACITY,
	DEFAULT_TEAM_COLORS,
} from "../../../common/constants.ts";
import getTeamInfos from "../../../common/getTeamInfos.ts";
import getUnusedAbbrevs from "../../../common/getUnusedAbbrevs.ts";
import type { Conf, Div } from "../../../common/types/gameAttributes.ts";
import type { Player } from "../../../common/types/player.ts";
import type { NonEmptyArray } from "@fne/kernel";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import {
	corruptedLeagueMessage,
	type ExhibitionLeagueWithSeasons,
} from "../Exhibition/types.ts";
import TeamForm, { getNumTeamsByDid } from "../ManageTeams/TeamForm.tsx";
import type { AddEditTeamInfo } from "./CustomizeTeams/addEditTeamInfo.ts";
import type { NewLeagueTeamWithoutRank } from "../../../common/newLeagueTypes.ts";
import { TeamsSplitNorthAmericaWorld } from "../../components/TeamsSplitNorthAmericaWorld.tsx";
import { orderBy, range } from "../../../common/utils.ts";
import { choice, randInt } from "../../../common/random.ts";
import { setTeamFormValue } from "../ManageTeams/teamFormValues.ts";
import { Dialog } from "@fne/ui";

export const getGodModeWarnings = ({
	is,
	t,
	godModeLimits,
}: {
	is?: boolean;
	t?: {
		pop: string;
		stadiumCapacity: string;
	};
	godModeLimits: View<"newLeague">["godModeLimits"];
}) => {
	const pop = t ? helpers.localeParseFloat(t.pop) : Number.NaN;
	const stadiumCapacity = t ? Number.parseInt(t.stadiumCapacity) : Number.NaN;

	const errors = [];
	if (!Number.isNaN(pop) && pop > godModeLimits.pop) {
		errors.push(
			fill(is ? copy.upsertTeam.popIsOver : copy.upsertTeam.popOver, {
				limit: godModeLimits.pop,
			}),
		);
	}
	if (
		!Number.isNaN(stadiumCapacity) &&
		stadiumCapacity > godModeLimits.stadiumCapacity
	) {
		errors.push(
			fill(is ? copy.upsertTeam.capacityIsOver : copy.upsertTeam.capacityOver, {
				limit: helpers.numberWithCommas(godModeLimits.stadiumCapacity),
			}),
		);
	}

	return errors;
};

const GodModeWarning = ({
	controlledTeam,
	godModeLimits,
}: {
	controlledTeam?: {
		pop: string;
		stadiumCapacity: string;
	};
	godModeLimits: View<"newLeague">["godModeLimits"];
}) => {
	const errors = getGodModeWarnings({ t: controlledTeam, godModeLimits });
	if (errors.length >= 1) {
		return (
			<div className="alert alert-danger mb-0">
				{fill(copy.upsertTeam.noAchievements, { reasons: errors.join(" or ") })}
			</div>
		);
	}

	return null;
};

const CUSTOM_TEAM = {
	tid: -1,
	region: "",
	name: "",
	abbrev: "NEW",
	pop: 1,
	// cid: div.cid,
	// did: div.did,
	cid: -1,
	did: -1,
};

type SetAddEditTeamInfo = (
	addEditTeamInfo: (info: AddEditTeamInfo) => AddEditTeamInfo,
) => void;

const SelectTeam = ({
	abbrev,
	addEditTeamInfo,
	setAddEditTeamInfo,
	disabled,
	onChange,
	currentTeams,
	realTeamInfo,
}: {
	abbrev: string | undefined;
	addEditTeamInfo: AddEditTeamInfo;
	setAddEditTeamInfo: SetAddEditTeamInfo;
	disabled: boolean;
	onChange: (t?: NewLeagueTeamWithoutRank) => void;
	currentTeams: NewLeagueTeamWithoutRank[];
} & Pick<View<"newLeague">, "realTeamInfo">) => {
	const [league, setLeague] = useState<
		ExhibitionLeagueWithSeasons | undefined
	>();
	const [allTeams, setAllTeams] = useState<
		NewLeagueTeamWithoutRank[] | undefined
	>();
	const [leagues, setLeagues] = useState<
		| {
				lid: number;
				name: string;
		  }[]
		| undefined
	>();
	const [loadingTeams, setLoadingTeams] = useState(false);
	const [noUsableLeagues, setNoUsableLeagues] = useState(false);

	const season = addEditTeamInfo.seasonLeague;
	const setSeason = (newSeason: number) => {
		if (
			addEditTeamInfo.type !== "add" ||
			addEditTeamInfo.addType !== "league"
		) {
			throw new Error("Invalid setSeason call");
		}

		setAddEditTeamInfo((info) => ({
			...info,
			seasonLeague: newSeason,
		}));
	};

	const loadTeams = async (
		league: ExhibitionLeagueWithSeasons,
		season: number,
		tidInput?: number | "random",
	) => {
		setLoadingTeams(true);

		// This sets controlledTeam to undefined, which disables the Save Team button
		onChange();

		const newInfo = await toWorker("exhibitionGame", "getSeasonInfo", {
			type: "league",
			lid: league.lid,
			season,
			pidOffset: 0,
		});

		const newTeams = orderBy(
			applyRealTeamInfos(newInfo.teams, realTeamInfo, season),
			["region", "name", "tid"],
		).map((t) => ({
			...t,
			tid: -1,
			cid: -1,
			did: -1,
			usePlayers: !!t.players,
		}));

		let newTeam;
		if (tidInput === "random") {
			newTeam = choice(newTeams);
		} else {
			if (typeof tidInput === "number") {
				newTeam = newTeams.find((t) => t.tid === tidInput);
			}
			if (!newTeam) {
				newTeam = newTeams.find((t) => t.abbrev === abbrev) ?? newTeams[0];
			}
		}

		setAllTeams(newTeams);
		setLoadingTeams(false);

		onChange(newTeam);
	};

	const loadLeague = async (lid: number) => {
		const seasons = await toWorker("exhibitionGame", "getSeasons", lid);
		if (!seasons) {
			return;
		}
		const newLeague: ExhibitionLeagueWithSeasons = {
			type: "league",
			lid,
			...seasons,
		};

		setLeague(newLeague);

		return newLeague;
	};

	const loadInitialTeams = useEffectEvent(async () => {
		if (addEditTeamInfo.addType === "random") {
			const availableAbbrevs = getUnusedAbbrevs([]);
			const param = availableAbbrevs.map((abbrev) => ({
				tid: -1,
				cid: -1,
				did: -1,
				abbrev,
			}));
			setAllTeams(
				orderBy(
					getTeamInfos(param).map((t) => ({
						...t,
						popRank: -1,
					})),
					["region", "name"],
				),
			);
		} else if (addEditTeamInfo.addType === "league") {
			const allLeagues = await toWorker(
				"exhibitionGame",
				"getLeagues",
				undefined,
			);
			setLeagues(allLeagues);

			// Try the previously selected league first, then fall back to the first league that loads, skipping any with missing/corrupted data
			const lids = allLeagues
				.map((league) => league.lid)
				.filter((lid) => lid !== addEditTeamInfo.lid);
			if (addEditTeamInfo.lid !== undefined) {
				lids.unshift(addEditTeamInfo.lid);
			}
			for (const lid of lids) {
				const league = await loadLeague(lid);
				if (league) {
					setAddEditTeamInfo((info) => ({
						...info,
						lid,
					}));
					const seasonToLoad =
						lid === addEditTeamInfo.lid &&
						addEditTeamInfo.seasonLeague !== undefined
							? addEditTeamInfo.seasonLeague
							: league.seasonEnd;
					await loadTeams(league, seasonToLoad);
					return;
				}
			}

			// If no usable leagues found, at least show something
			setNoUsableLeagues(true);
			onChange({ ...CUSTOM_TEAM });
		}
	});

	// We only want this to run when changing the type
	useEffect(() => {
		loadInitialTeams();
	}, [addEditTeamInfo.type, addEditTeamInfo.addType]);

	if (addEditTeamInfo.type !== "add") {
		return null;
	}

	let availableTeams = allTeams;
	if (availableTeams && addEditTeamInfo.hideDupeAbbrevs) {
		const currentAbbrevs = new Set(currentTeams.map((t) => t.abbrev));
		availableTeams = availableTeams.filter(
			(t) => !currentAbbrevs.has(t.abbrev),
		);
	}
	const availableAbbrevs = availableTeams?.map((t) => t.abbrev);
	const actualAbbrev =
		abbrev !== undefined && availableAbbrevs?.includes(abbrev)
			? abbrev
			: "custom";

	const actualDisabled =
		disabled || (addEditTeamInfo.addType !== "random" && !league);

	let noLeaguesMessage;
	if (leagues?.length === 0) {
		noLeaguesMessage = copy.upsertTeam.noLeagues;
	} else if (noUsableLeagues) {
		noLeaguesMessage = copy.upsertTeam.noUsableLeagues;
	}

	return (
		<>
			<div className="d-flex align-items-center">
				<select
					className="form-select"
					value={addEditTeamInfo.addType}
					onChange={(event) => {
						const addType = event.target.value;
						if (addType === "random" || addType === "league") {
							setAddEditTeamInfo((info) => ({ ...info, addType }));
						}
					}}
					disabled={disabled}
					style={{
						maxWidth: 200,
					}}
				>
					<option value="random">{copy.upsertTeam.randomPlayersTeam}</option>

					<option value="league">{copy.upsertTeam.fromLeague}</option>
				</select>
				{addEditTeamInfo.addType === "league" ? (
					noLeaguesMessage !== undefined ? (
						<div className="text-danger ms-2">{noLeaguesMessage}</div>
					) : (
						<select
							className="form-select ms-2"
							value={addEditTeamInfo.lid}
							onChange={async (event) => {
								const lid = Number.parseInt(event.target.value);
								const league = await loadLeague(lid);
								if (!league) {
									showNotification({
										type: "error",
										text: corruptedLeagueMessage,
									});
									return;
								}
								setAddEditTeamInfo((info) => ({
									...info,
									lid,
								}));
								setSeason(league.seasonEnd);
								await loadTeams(league, league.seasonEnd);
							}}
							disabled={disabled}
							style={{
								maxWidth: 300,
							}}
						>
							{leagues ? (
								leagues.map((league) => (
									<option key={league.lid} value={league.lid}>
										{league.name}
									</option>
								))
							) : (
								<option value="loading">{copy.exhibition.loading}</option>
							)}
						</select>
					)
				) : null}
			</div>
			{addEditTeamInfo.addType === "league" &&
			noLeaguesMessage !== undefined ? null : (
				<>
					<div className="input-group mt-3" style={{ maxWidth: 508 }}>
						{addEditTeamInfo.addType !== "random" ? (
							<select
								className="form-select"
								value={season}
								onChange={async (event) => {
									const value = Number.parseInt(event.target.value);
									setSeason(value);
									await loadTeams(league!, value);
								}}
								disabled={actualDisabled}
								style={{
									maxWidth: 75,
								}}
							>
								{league
									? range(league.seasonEnd, league.seasonStart - 1).map((i) => (
											<option key={i} value={i}>
												{i}
											</option>
										))
									: null}
							</select>
						) : null}
						<select
							className="form-select"
							disabled={
								actualDisabled || availableTeams === undefined || loadingTeams
							}
							value={actualAbbrev}
							onChange={(event) => {
								const newAbbrev = event.target.value;
								if (newAbbrev === "custom") {
									onChange({ ...CUSTOM_TEAM });
								} else {
									const t = availableTeams?.find((t) => t.abbrev === newAbbrev);
									if (t) {
										onChange(t);
									}
								}
							}}
						>
							{addEditTeamInfo.addType === "random" ? (
								<option value="custom">{copy.upsertTeam.customTeam}</option>
							) : availableTeams === undefined ? (
								<option value="loading">{copy.exhibition.loading}</option>
							) : null}
							{addEditTeamInfo.addType === "random" && availableTeams ? (
								<TeamsSplitNorthAmericaWorld
									teams={availableTeams}
									option={(t) => (
										<option key={t.abbrev} value={t.abbrev}>
											{t.region} {t.name} ({t.abbrev})
										</option>
									)}
								/>
							) : (
								availableTeams?.map((t) => (
									<option key={t.abbrev} value={t.abbrev}>
										{t.region} {t.name} ({t.abbrev})
										{t.seasonInfo
											? ` ${helpers.formatRecord(t.seasonInfo)}${
													t.seasonInfo.roundsWonText
														? `, ${t.seasonInfo.roundsWonText}`
														: ""
												}`
											: null}
									</option>
								))
							)}
						</select>
						<button
							className="btn btn-light-bordered"
							type="button"
							disabled={actualDisabled}
							onClick={async () => {
								if (addEditTeamInfo.addType !== "random" && league) {
									const randomSeason = randInt(
										league.seasonStart,
										league.seasonEnd,
									);
									setSeason(randomSeason);
									await loadTeams(league, randomSeason, "random");
								} else if (availableTeams) {
									const t = choice(availableTeams);
									onChange(t);
								}
							}}
						>
							{copy.exhibition.random}
						</button>
					</div>
					<div className="form-check mt-1">
						<input
							className="form-check-input"
							type="checkbox"
							checked={addEditTeamInfo.hideDupeAbbrevs}
							id="hideDupeAbbrevs"
							onChange={() => {
								setAddEditTeamInfo((info) => ({
									...info,
									hideDupeAbbrevs: !info.hideDupeAbbrevs,
								}));
							}}
						/>
						<label className="form-check-label" htmlFor="hideDupeAbbrevs">
							{copy.upsertTeam.hideDupes}
						</label>
					</div>
				</>
			)}
		</>
	);
};

const UpsertTeamModal = ({
	addEditTeamInfo,
	setAddEditTeamInfo,
	teams,
	confs,
	divs,
	onCancel,
	onSave,
	godModeLimits,
	realTeamInfo,
}: {
	addEditTeamInfo: AddEditTeamInfo;
	setAddEditTeamInfo: SetAddEditTeamInfo;
	teams: NewLeagueTeamWithoutRank[];
	confs: NonEmptyArray<Conf>;
	divs: NonEmptyArray<Div>;
	onCancel: () => void;
	onSave: (t: NewLeagueTeamWithoutRank) => void;
} & Pick<View<"newLeague">, "godModeLimits" | "realTeamInfo">) => {
	const getNewControlledTeam = useCallback(
		(t: NewLeagueTeamWithoutRank | undefined) => {
			if (t) {
				return {
					...t,
					pop: String(t.pop),
					stadiumCapacity: String(
						t.stadiumCapacity ?? DEFAULT_STADIUM_CAPACITY,
					),
					colors: t.colors ?? DEFAULT_TEAM_COLORS,
					jersey: t.jersey ?? DEFAULT_JERSEY,
					did: String(addEditTeamInfo.did),
					imgURL: t.imgURL ?? "",
					imgURLSmall: t.imgURLSmall ?? "",
				};
			}
		},
		[addEditTeamInfo.did],
	);

	const [controlledTeam, setControlledTeam] = useState<
		| {
				tid: number;
				region: string;
				name: string;
				abbrev: string;
				pop: string;
				stadiumCapacity: string;
				colors: [string, string, string];
				jersey: string;
				did: string;
				imgURL: string;
				imgURLSmall: string;
				usePlayers?: boolean;
				players?: Player[];
		  }
		| undefined
	>(() => {
		let t: NewLeagueTeamWithoutRank | undefined;
		if (addEditTeamInfo.type === "edit") {
			t = teams.find((t) => t.tid === addEditTeamInfo.tidEdit);
		} else if (
			addEditTeamInfo.type === "add" &&
			addEditTeamInfo.addType === "random"
		) {
			t = { ...CUSTOM_TEAM };
		} else {
			// Will be loaded asynchronously in SelectTeam
		}

		return getNewControlledTeam(t);
	});

	const newControlledTeam = useCallback(
		(t: NewLeagueTeamWithoutRank | undefined) => {
			setControlledTeam(getNewControlledTeam(t));
		},
		[getNewControlledTeam],
	);

	const save = () => {
		if (controlledTeam === undefined) {
			throw new Error("Invalid team");
		}
		const did = Number.parseInt(controlledTeam.did);
		const div = divs.find((div) => div.did === did);
		if (!div) {
			throw new Error("Invalid div");
		}

		const tid = addEditTeamInfo.type === "edit" ? controlledTeam.tid : -1;

		const edited = {
			...controlledTeam,
			region: controlledTeam.region,
			name: controlledTeam.name,
			abbrev: controlledTeam.abbrev,
			pop: helpers.localeParseFloat(controlledTeam.pop),
			stadiumCapacity: Number.parseInt(controlledTeam.stadiumCapacity),
			colors: controlledTeam.colors,
			jersey: controlledTeam.jersey,
			tid,
			did,
			cid: div.cid,
			imgURL: controlledTeam.imgURL,
			imgURLSmall:
				controlledTeam.imgURLSmall === ""
					? undefined
					: controlledTeam.imgURLSmall,
		};

		const errors = [];
		let errorMessage: string | undefined;
		if (Number.isNaN(edited.pop)) {
			errors.push(copy.upsertTeam.populationName);
		}
		if (Number.isNaN(edited.stadiumCapacity)) {
			errors.push(copy.upsertTeam.capacityName);
		}
		if (errors.length === 1) {
			errorMessage = fill(copy.upsertTeam.mustBeNumber, { field: errors[0]! });
		} else if (errors.length > 1) {
			errorMessage = fill(copy.upsertTeam.mustBeNumbers, {
				first: errors[0]!,
				second: errors[1]!,
			});
		}
		if (errorMessage) {
			showNotification({
				type: "error",
				text: errorMessage,
			});
			return;
		}

		onSave(edited);
	};

	// Use the division from the form for the team being added or edited
	const dids = teams
		.filter(
			(t) =>
				addEditTeamInfo.type !== "edit" || t.tid !== addEditTeamInfo.tidEdit,
		)
		.map((t) => t.did);
	if (controlledTeam) {
		dids.push(Number.parseInt(controlledTeam.did));
	}
	const numTeamsByDid = getNumTeamsByDid(dids);

	return (
		<Dialog
			size="lg"
			open={addEditTeamInfo.type !== "none"}
			onClose={onCancel}
			title={
				addEditTeamInfo.type === "edit"
					? copy.manageConfs.editTeam
					: copy.customizeTeams.addTeam
			}
			footer={
				<>
					<button className="btn btn-secondary" onClick={onCancel}>
						{copy.buttons.cancel}
					</button>
					<button
						className="btn btn-primary"
						onClick={save}
						disabled={!controlledTeam}
					>
						{addEditTeamInfo.type === "edit"
							? copy.manageConfs.saveTeam
							: copy.customizeTeams.addTeam}
					</button>
				</>
			}
		>
			{addEditTeamInfo.type !== "edit" ? (
				<div className="border-bottom pb-3 mb-3">
					<SelectTeam
						key={addEditTeamInfo.type}
						abbrev={controlledTeam?.abbrev}
						addEditTeamInfo={addEditTeamInfo}
						setAddEditTeamInfo={setAddEditTeamInfo}
						disabled={!controlledTeam}
						onChange={newControlledTeam}
						currentTeams={teams}
						realTeamInfo={realTeamInfo}
					/>
				</div>
			) : null}
			{controlledTeam ? (
				<form
					onSubmit={(event) => {
						event.preventDefault();
						save();
					}}
				>
					<div className="row">
						<TeamForm
							classNamesCol={[
								"col-6",
								"col-6",
								"col-6",
								"col-6",
								"col-6",
								"col-6",
								"col-6",
								"col-6",
								"col-6",
								"col-6",
								"col-6",
							]}
							confs={confs}
							divs={divs}
							handleInputChange={(field, event) => {
								if (field === "usePlayers") {
									setControlledTeam({
										...controlledTeam,
										usePlayers: !controlledTeam.usePlayers,
									});
								} else {
									setControlledTeam(
										setTeamFormValue(controlledTeam, field, event.target.value),
									);
								}
							}}
							hideStatus
							numTeamsByDid={numTeamsByDid}
							t={controlledTeam}
							showPlayers={!!controlledTeam.players}
						/>
					</div>
					<button className="d-none" type="submit" />
				</form>
			) : (
				copy.exhibition.loading
			)}
			<GodModeWarning
				controlledTeam={controlledTeam}
				godModeLimits={godModeLimits}
			/>
		</Dialog>
	);
};

export default UpsertTeamModal;
