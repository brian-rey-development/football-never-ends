import { useReducer, useState, type Dispatch } from "react";
import {
	INITIAL_ADD_EDIT_TEAM_INFO,
	type AddEditTeamInfo,
} from "./addEditTeamInfo.ts";
import {
	getAbbrevsUsedMultipleTimes,
	type ConfsDivsTeams,
} from "./confsDivsTeams.ts";
import { fetchRandomTeams, type RandomizeOptions } from "./randomizeTeams.ts";
import { makeReducer, type Action } from "./reducer.ts";

const reducer = makeReducer(true);

const EMPTY_STRUCTURE: ConfsDivsTeams = {
	confs: [
		{
			cid: 0,
			name: "New Conference",
		},
	],
	divs: [
		{
			did: 0,
			cid: 0,
			name: "New Division",
		},
	],
	teams: [],
};

const useAddEditTeamInfo = () => {
	const [addEditTeamInfo, setAddEditTeamInfo] = useState<AddEditTeamInfo>(
		INITIAL_ADD_EDIT_TEAM_INFO,
	);

	const editTeam = (tidEdit: number, did: number) => {
		setAddEditTeamInfo({
			...addEditTeamInfo,
			type: "edit",
			tidEdit,
			did,
		});
	};

	const addTeam = (did: number) => {
		setAddEditTeamInfo({ ...addEditTeamInfo, type: "add", did });
	};

	return { addEditTeamInfo, setAddEditTeamInfo, editTeam, addTeam };
};

const useRandomize = ({
	current,
	dispatch,
	getDefaultConfsDivsTeams,
}: {
	current: ConfsDivsTeams;
	dispatch: Dispatch<Action>;
	getDefaultConfsDivsTeams: () => ConfsDivsTeams;
}) => {
	const [randomizingState, setRandomizingState] = useState<
		undefined | "modal" | "randomizing"
	>();

	const randomize = async (options: RandomizeOptions) => {
		const state = await fetchRandomTeams({
			...options,
			current,
			getDefaultConfsDivsTeams,
		});
		dispatch({ type: "setState", ...state });
		setRandomizingState(undefined);
	};

	return { randomizingState, setRandomizingState, randomize };
};

export const useCustomizeTeamsState = ({
	initial,
	getDefaultConfsDivsTeams,
}: {
	initial: ConfsDivsTeams;
	getDefaultConfsDivsTeams: () => ConfsDivsTeams;
}) => {
	const [{ confs, divs, teams }, dispatch] = useReducer(reducer, {
		confs: [...initial.confs],
		divs: [...initial.divs],
		teams: [...initial.teams],
	});
	const addEdit = useAddEditTeamInfo();
	const randomizing = useRandomize({
		current: { confs, divs, teams },
		dispatch,
		getDefaultConfsDivsTeams,
	});

	const resetClear = () => {
		dispatch({ type: "setState", ...EMPTY_STRUCTURE });
	};

	const resetDefault = () => {
		dispatch({ type: "setState", ...getDefaultConfsDivsTeams() });
	};

	return {
		confs,
		divs,
		teams,
		dispatch,
		...addEdit,
		...randomizing,
		abbrevsUsedMultipleTimes: getAbbrevsUsedMultipleTimes(teams),
		resetClear,
		resetDefault,
	};
};
