import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { toolPage } from "../../components/ToolFrame.tsx";
import { Fragment, useCallback, useReducer, type SubmitEvent } from "react";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import AddRemove from "./AddRemove.tsx";
import type { View } from "@fne/contract";
import {
	PHASE,
	PHASES_WHERE_TEAMS_CAN_BE_DISABLED,
} from "../../../common/constants.ts";
import TeamForm, { getNumTeamsByDid } from "./TeamForm.tsx";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { useLocal } from "../../util/local.ts";
import { setTeamFormValue } from "./teamFormValues.ts";

export const nextSeasonWarning = copy.manageTeams.nextSeasonWarning;

type State = {
	saving: boolean;
	teams: View<"manageTeams">["teams"];
};

export type Action =
	| {
			type: "startSaving";
	  }
	| {
			type: "doneSaving";
	  }
	| {
			type: "updateTeam";
			tid: number;
			field: string;
			value: string;
	  }
	| {
			type: "addTeam";
			team: State["teams"][number];
	  };

const reducer = (state: State, action: Action): State => {
	switch (action.type) {
		case "startSaving":
			return {
				...state,
				saving: true,
			};
		case "doneSaving":
			return {
				...state,
				saving: false,
			};
		case "updateTeam": {
			const newTeams = state.teams.slice();
			const index = newTeams.findIndex((t) => t.tid === action.tid);
			if (index < 0) {
				throw new Error(`No team found with tid ${action.tid}`);
			}

			// Copy, so the previous state is not mutated
			const t = { ...newTeams[index]! };
			newTeams[index] = t;

			if (action.field.startsWith("colors")) {
				t.colors = setTeamFormValue(t, action.field, action.value).colors;
			} else if (action.field === "did") {
				t[action.field] = Number.parseInt(action.value);
			} else if (action.field === "disabled") {
				t[action.field] = action.value === "1";
			} else {
				Object.assign(t, { [action.field]: action.value });
			}
			return {
				...state,
				teams: newTeams,
			};
		}
		case "addTeam":
			return {
				...state,
				teams: [...state.teams, action.team],
			};
	}
};

const getUniqueAbbrevsErrorMessage = (teams: { abbrev: string }[]) => {
	const grouped = Map.groupBy(teams, (t) => t.abbrev);

	const duplicateInfos = [];

	for (const [abbrev, teams] of grouped) {
		const count = teams.length;
		if (count > 1) {
			duplicateInfos.push({
				abbrev,
				count,
			});
		}
	}

	if (duplicateInfos.length === 0) {
		return;
	}

	if (duplicateInfos.length === 1) {
		const { abbrev, count } = duplicateInfos[0]!;
		return richInline(copy.manageTeams.duplicateOne, {
			count,
			abbrev: <b>{abbrev}</b>,
		});
	}

	return richInline(copy.manageTeams.duplicateMany, {
		list: duplicateInfos.map(({ abbrev, count }, i) => (
			<Fragment key={abbrev}>
				{i > 0 ? ", " : null}
				<b>{abbrev}:</b> {count}
			</Fragment>
		)),
	});
};

const ManageTeams = (props: View<"manageTeams">) => {
	const { godMode, phase } = useLocal(["godMode", "phase"]);

	const [state, dispatchUnwrapped] = useReducer(reducer, {
		saving: false,
		teams: props.teams,
	});

	const { setDirty } = useBlocker();

	const dispatch: typeof dispatchUnwrapped = useCallback(
		(action) => {
			setDirty(action.type !== "doneSaving");
			dispatchUnwrapped(action);
		},
		[setDirty],
	);

	const handleInputChange =
		(tid: number) => (field: string, event: { target: { value: string } }) => {
			const value = event.target.value;

			dispatch({ type: "updateTeam", tid, field, value });
		};

	const handleSubmit = async (e: SubmitEvent) => {
		e.preventDefault();
		dispatch({ type: "startSaving" });

		try {
			await toWorker("main", "updateTeamInfo", {
				teams: state.teams,
				from: "manageTeams",
			});

			let text: string = copy.manageTeams.saved;

			if (phase >= PHASE.PLAYOFFS) {
				text += `<br /><br />${nextSeasonWarning}`;
			}

			showNotification({
				type: "success",
				text,
			});
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
		}

		dispatch({ type: "doneSaving" });
	};

	useTitleBar({
		hideBar: true,
		title: copy.manageTeams.pageTitle,
	});

	if (props.autoRelocate) {
		return (
			<p>
				{richInline(copy.manageTeams.relocationPending, {
					link: (
						<a href={helpers.leagueUrl(["auto_relocate"])}>
							{copy.manageTeams.relocationVote}
						</a>
					),
				})}
			</p>
		);
	}

	const disableStatus =
		!godMode || !PHASES_WHERE_TEAMS_CAN_BE_DISABLED.has(phase);

	const { saving, teams } = state;

	const uniqueAbbrevsErrorMessage = getUniqueAbbrevsErrorMessage(teams);

	const numTeamsByDid = getNumTeamsByDid(
		teams.filter((t) => !t.disabled).map((t) => t.did),
	);

	return (
		<>
			{!godMode ? (
				<div>
					<span className="alert alert-warning d-inline-block">
						{richInline(copy.manageTeams.godModeHint, {
							link: (
								<a href={helpers.leagueUrl(["god_mode"])}>
									{copy.manageTeams.godMode}
								</a>
							),
						})}
					</span>
				</div>
			) : null}

			{godMode ? (
				<>
					<AddRemove dispatch={dispatch} phase={phase} saving={saving} />
					<h2 className="mt-sm-3">{copy.manageTeams.editTitle}</h2>
				</>
			) : null}

			{phase >= PHASE.PLAYOFFS ? (
				<div>
					<span className="alert alert-warning d-inline-block">
						{nextSeasonWarning}
					</span>
				</div>
			) : null}

			<div className="row gx-2 d-none d-lg-flex fw-bold mb-2">
				<div className="col-lg-2">
					<br />
					{copy.teamForm.region}
				</div>
				<div className="col-lg-1">
					<br />
					{copy.teamForm.name}
				</div>
				<div className="col-lg-1">
					<br />
					{copy.teamForm.abbrev}
				</div>
				<div className="col-lg-1">
					<br />
					{copy.teamForm.division}
				</div>
				<div className="col-lg-1">
					{copy.manageTeams.populationHead}
					<br />
					{copy.manageTeams.millionsHead}
				</div>
				<div className="col-lg-1">
					{copy.manageTeams.stadiumHead}
					<br />
					{copy.manageTeams.capacityHead}
				</div>
				<div className="col-lg-1">
					<br />
					{copy.teamForm.logoUrl}
				</div>
				<div className="col-lg-1">
					<br />
					{copy.teamForm.smallLogo}
				</div>
				<div className="col-lg-2">
					<br />
					{copy.teamForm.jersey}
				</div>
				<div className="col-lg-1">
					<br />
					{copy.teamForm.status}
				</div>
			</div>

			<form onSubmit={handleSubmit}>
				<div className="row gx-2">
					{teams.map((t) => (
						<Fragment key={t.tid}>
							<TeamForm
								classNamesCol={[
									"col-6 col-lg-2",
									"col-6 col-lg-1",
									"col-6 col-lg-1",
									"col-6 col-lg-1",
									"col-6 col-lg-1",
									"col-6 col-lg-1",
									"col-6 col-lg-1",
									"col-6 col-lg-1",
									"col-6 col-lg-2",
									"col-6 col-lg-1",
									"d-none",
								]}
								classNameLabel="d-lg-none"
								confs={props.confs}
								divs={props.divs}
								handleInputChange={handleInputChange(t.tid)}
								disablePop={!godMode}
								disableStatus={disableStatus}
								disableStadiumCapacity={!godMode}
								moveButton
								numTeamsByDid={numTeamsByDid}
								t={t}
							/>
							<div className="col-12 d-lg-none" style={{ marginTop: -12 }}>
								<hr className="my-hr" />
							</div>
						</Fragment>
					))}
				</div>
				<div className="text-center">
					{uniqueAbbrevsErrorMessage ? (
						<div className="alert alert-danger d-inline-block">
							<b>{copy.manageTeams.warning}</b> {uniqueAbbrevsErrorMessage}
						</div>
					) : null}
					<div>
						<button type="submit" className="btn btn-primary" disabled={saving}>
							{copy.manageTeams.update}
						</button>
					</div>
				</div>
			</form>
		</>
	);
};

export default toolPage(ManageTeams, {
	context: copy.manageTeams.context,
	title: copy.manageTeams.title,
});
