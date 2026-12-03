import { copy, fill } from "../copy.ts";
import { richInline } from "../util/richText.tsx";
import { toolPage } from "../components/ToolFrame.tsx";
import { useReducer, useState } from "react";
import useTitleBar from "../hooks/useTitleBar.tsx";
import { helpers } from "../util/helpers.ts";
import { useAction } from "../util/useAction.ts";
import { showNotification } from "../util/showNotification.ts";
import { toWorker } from "../util/toWorker.ts";
import { useLocal } from "../util/local.ts";
import type { Conf, Div } from "../../common/types/gameAttributes.ts";
import type { NonEmptyArray } from "@fne/kernel";
import type { View } from "@fne/contract";
import {
	DEFAULT_JERSEY,
	DEFAULT_STADIUM_CAPACITY,
	DEFAULT_TEAM_COLORS,
	PHASE,
	PHASES_WHERE_TEAMS_CAN_BE_DISABLED,
} from "../../common/constants.ts";
import { Conferences } from "./NewLeague/CustomizeTeams/Conferences.tsx";
import { getAbbrevsUsedMultipleTimes } from "./NewLeague/CustomizeTeams/confsDivsTeams.ts";
import { makeReducer } from "./NewLeague/CustomizeTeams/reducer.ts";
import { StickyBottomButtons } from "../components/StickyBottomButtons.tsx";
import type { NewLeagueTeamWithoutRank } from "../../common/newLeagueTypes.ts";
import TeamForm, { getNumTeamsByDid } from "./ManageTeams/TeamForm.tsx";
import { nextSeasonWarning } from "./ManageTeams/index.tsx";
import { useBlocker } from "../hooks/useBlocker.ts";
import { setTeamFormValue } from "./ManageTeams/teamFormValues.ts";
import { Dialog } from "@fne/ui";

const EditTeamModal = ({
	t,
	confs,
	divs,
	onCancel,
	onSave,
	teams,
}: {
	t: NewLeagueTeamWithoutRank | undefined;
	confs: NonEmptyArray<Conf>;
	divs: NonEmptyArray<Div>;
	onCancel: () => void;
	onSave: (t: NewLeagueTeamWithoutRank) => void;
	teams: NewLeagueTeamWithoutRank[];
}) => {
	const { godMode, phase } = useLocal(["godMode", "phase"]);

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
		  }
		| undefined
	>();

	if (t && (!controlledTeam || controlledTeam.tid !== t.tid)) {
		setControlledTeam({
			...t,
			pop: String(t.pop),
			stadiumCapacity: String(t.stadiumCapacity),
			colors: t.colors ?? DEFAULT_TEAM_COLORS,
			jersey: t.jersey ?? DEFAULT_JERSEY,
			did: String(t.did),
			imgURL: t.imgURL ?? "",
			imgURLSmall: t.imgURLSmall ?? "",
		});
	}

	// See comments in ColorPicker explaining why this is needed
	if (!controlledTeam || !t) {
		return null;
	}

	const disableStatus =
		!godMode || !PHASES_WHERE_TEAMS_CAN_BE_DISABLED.has(phase);

	// Use the division from the form for the team being edited
	const numTeamsByDid = getNumTeamsByDid([
		...teams.filter((t2) => t2.tid !== t.tid).map((t2) => t2.did),
		Number.parseInt(controlledTeam.did),
	]);

	const save = () => {
		const did = Number.parseInt(controlledTeam.did);
		const div = divs.find((div) => div.did === did);
		if (!div) {
			throw new Error("Invalid div");
		}

		onSave({
			tid: controlledTeam.tid,
			region: controlledTeam.region,
			name: controlledTeam.name,
			abbrev: controlledTeam.abbrev,
			pop: helpers.localeParseFloat(controlledTeam.pop),
			stadiumCapacity: Number.parseInt(controlledTeam.stadiumCapacity),
			colors: controlledTeam.colors,
			jersey: controlledTeam.jersey,
			did,
			cid: div.cid,
			imgURL: controlledTeam.imgURL,
			imgURLSmall:
				controlledTeam.imgURLSmall === ""
					? undefined
					: controlledTeam.imgURLSmall,
		});
	};

	return (
		<Dialog
			size="lg"
			open={!!t}
			onClose={onCancel}
			title={copy.manageConfs.editTeam}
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
						{copy.manageConfs.saveTeam}
					</button>
				</>
			}
		>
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
							"d-none",
						]}
						confs={confs}
						divs={divs}
						handleInputChange={(field, event) => {
							setControlledTeam(
								setTeamFormValue(controlledTeam, field, event.target.value),
							);
						}}
						disablePop={!godMode}
						disableStatus={disableStatus}
						disableStadiumCapacity={!godMode}
						numTeamsByDid={numTeamsByDid}
						t={controlledTeam}
					/>
				</div>
				<button className="d-none" type="submit" />
			</form>
		</Dialog>
	);
};

const ManageConfs = ({
	actualPhase,
	autoRelocate,
	initialConfs,
	initialDivs,
	initialTeams,
}: View<"manageConfs">) => {
	const { setDirty } = useBlocker();

	const [{ confs, divs, teams }, dispatch] = useReducer(
		makeReducer(false, setDirty),
		{
			confs: [...initialConfs],
			divs: [...initialDivs],
			teams: [...initialTeams],
		},
	);
	const { busy: saving, run } = useAction();

	const [editTeam, setEditTeam] = useState<
		NewLeagueTeamWithoutRank | undefined
	>();

	useTitleBar({
		hideBar: true,
		title: copy.manageConfs.pageTitle,
	});

	if (autoRelocate) {
		return (
			<p>
				{richInline(copy.manageConfs.relocationPending, {
					link: (
						<a href={helpers.leagueUrl(["auto_relocate"])}>
							{copy.manageTeams.relocationVote}
						</a>
					),
				})}
			</p>
		);
	}

	const abbrevsUsedMultipleTimes = getAbbrevsUsedMultipleTimes(teams);

	return (
		<>
			{actualPhase >= PHASE.PLAYOFFS ? (
				<p className="alert alert-warning d-inline-block">
					{nextSeasonWarning}
				</p>
			) : null}

			<Conferences
				confs={confs}
				divs={divs}
				teams={teams}
				dispatch={dispatch}
				allowDeleteTeams={false}
				addTeam={undefined}
				editTeam={(tid) => {
					setEditTeam(teams.find((t) => t.tid === tid));
				}}
				abbrevsUsedMultipleTimes={abbrevsUsedMultipleTimes}
			/>

			<StickyBottomButtons>
				<form
					className="ms-auto"
					onSubmit={async (event) => {
						event.preventDefault();

						if (abbrevsUsedMultipleTimes.length > 0) {
							showNotification({
								type: "error",
								text: fill(copy.manageConfs.duplicateAbbrevs, {
									abbrevs: abbrevsUsedMultipleTimes.join(", "),
								}),
							});
							return;
						}

						await run(async () => {
							await toWorker("main", "updateConfsDivs", {
								confs,
								divs,
								teams: teams.map((t) => {
									return {
										...t,

										// I don't think this is necessary, but it's complicated getting the types right!
										colors: t.colors ?? DEFAULT_TEAM_COLORS,
										jersey: t.jersey ?? DEFAULT_JERSEY,
										stadiumCapacity:
											t.stadiumCapacity ?? DEFAULT_STADIUM_CAPACITY,
									};
								}),
							});

							let text: string = copy.manageConfs.saved;

							if (actualPhase >= PHASE.PLAYOFFS) {
								text += `<br /><br />${nextSeasonWarning}`;
							}

							showNotification({
								type: "success",
								text,
							});

							setDirty(false);
						});
					}}
				>
					<button
						className="btn btn-primary me-2"
						type="submit"
						disabled={saving || confs.length === 0 || divs.length === 0}
					>
						{copy.manageConfs.save}
					</button>
				</form>
			</StickyBottomButtons>

			<EditTeamModal
				key={editTeam?.tid}
				t={editTeam}
				// Can never actually get down to 0 confs/divs through ManageConfs, but the reducer function is shared with CustomizeTeams where you can!
				confs={confs as NonEmptyArray<Conf>}
				divs={divs as NonEmptyArray<Div>}
				onSave={(t) => {
					dispatch({ type: "editTeam", t });
					setEditTeam(undefined);
				}}
				onCancel={() => {
					setEditTeam(undefined);
				}}
				teams={teams}
			/>
		</>
	);
};

export default toolPage(ManageConfs, {
	context: copy.manageTeams.context,
	title: copy.manageConfs.title,
});
