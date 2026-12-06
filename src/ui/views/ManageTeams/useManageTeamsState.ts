import { useCallback, useReducer } from "react";
import type { View } from "@fne/contract";
import { PHASE } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { copy } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { setTeamFormValue } from "./teamFormValues.ts";

export type ManageTeam = View<"manageTeams">["teams"][number];

type State = {
	saving: boolean;
	teams: ManageTeam[];
};

export type Action =
	| { type: "startSaving" }
	| { type: "doneSaving" }
	| { type: "updateTeam"; tid: number; field: string; value: string }
	| { type: "addTeam"; team: ManageTeam };

const withField = (t: ManageTeam, field: string, value: string): ManageTeam => {
	if (field.startsWith("colors")) {
		return { ...t, colors: setTeamFormValue(t, field, value).colors };
	}
	if (field === "did") {
		return { ...t, did: Number.parseInt(value) };
	}
	if (field === "disabled") {
		return { ...t, disabled: value === "1" };
	}
	return { ...t, [field]: value };
};

const updateTeam = (
	teams: ManageTeam[],
	{ tid, field, value }: { tid: number; field: string; value: string },
) => {
	if (!teams.some((t) => t.tid === tid)) {
		throw new Error(`No team found with tid ${tid}`);
	}
	return teams.map((t) => (t.tid === tid ? withField(t, field, value) : t));
};

const reducer = (state: State, action: Action): State => {
	switch (action.type) {
		case "startSaving":
			return { ...state, saving: true };
		case "doneSaving":
			return { ...state, saving: false };
		case "updateTeam":
			return { ...state, teams: updateTeam(state.teams, action) };
		case "addTeam":
			return { ...state, teams: [...state.teams, action.team] };
	}
};

const savedText = (phase: Phase) =>
	phase >= PHASE.PLAYOFFS
		? `${copy.manageTeams.saved}<br /><br />${copy.manageTeams.nextSeasonWarning}`
		: copy.manageTeams.saved;

export const useManageTeamsState = (
	initialTeams: ManageTeam[],
	phase: Phase,
) => {
	const [state, dispatchUnwrapped] = useReducer(reducer, {
		saving: false,
		teams: initialTeams,
	});
	const { setDirty } = useBlocker();

	const dispatch = useCallback(
		(action: Action) => {
			setDirty(action.type !== "doneSaving");
			dispatchUnwrapped(action);
		},
		[setDirty],
	);

	const edit = (tid: number) => (field: string, value: string) => {
		dispatch({ type: "updateTeam", tid, field, value });
	};

	const save = async () => {
		dispatch({ type: "startSaving" });
		try {
			await toWorker("main", "updateTeamInfo", {
				teams: state.teams,
				from: "manageTeams",
			});
			showNotification({ type: "success", text: savedText(phase) });
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
		}
		dispatch({ type: "doneSaving" });
	};

	return { ...state, dispatch, edit, save };
};
