import { useEffect, useState } from "react";
import { clamp, last } from "@fne/kernel";
import type { View } from "@fne/contract";
import type { ExpansionDraftSetupTeam } from "../../../common/types/gameAttributes.ts";
import {
	DEFAULT_JERSEY,
	DEFAULT_STADIUM_CAPACITY,
	DEFAULT_TEAM_COLORS,
} from "../../../common/constants.ts";
import { helpers } from "../../util/helpers.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { useLocal } from "../../util/local.ts";
import { setTeamFormValue } from "../ManageTeams/teamFormValues.ts";

type Props = View<"expansionDraft">;

type Setup = {
	numProtectedPlayers?: string;
	numPerTeam?: string;
	teams?: ExpansionDraftSetupTeam[];
};

export const BLANK_TEAM = "_BLANK_TEAM_ABBREV_";

const blankTeam = (divs: Props["divs"]): ExpansionDraftSetupTeam => ({
	abbrev: "AAA",
	region: "",
	name: "",
	imgURL: "",
	colors: DEFAULT_TEAM_COLORS,
	jersey: DEFAULT_JERSEY,
	pop: "1",
	stadiumCapacity: String(DEFAULT_STADIUM_CAPACITY),
	did: String(last(divs).did),
	takeControl: false,
});

const withControl = (
	teams: ExpansionDraftSetupTeam[],
	index: number,
	checked: boolean,
	multiTeamMode: boolean,
) =>
	checked
		? withSingleControl(teams, index, multiTeamMode)
		: teams.map((t, j) => (j === index ? { ...t, takeControl: false } : t));

const withSingleControl = (
	teams: ExpansionDraftSetupTeam[],
	index: number,
	multiTeamMode: boolean,
) =>
	teams.map((t, j) => ({
		...t,
		takeControl: multiTeamMode ? j === index || t.takeControl : j === index,
	}));

const perTeamOf = (props: Props, count: number) =>
	String(
		helpers.getExpansionDraftMinimumPlayersPerActiveTeam(
			count,
			props.minRosterSize,
			props.numActiveTeams,
		),
	);

const protectedOf = (props: Props, count: number) =>
	String(clamp(props.defaultNumProtectedPlayers - count, 0, Infinity));

const setupOf = (props: Props, teams: ExpansionDraftSetupTeam[]) => ({
	numProtectedPlayers: protectedOf(props, teams.length),
	numPerTeam: perTeamOf(props, teams.length),
	teams,
});

const useSetupValues = (props: Props) => {
	const [teams, setTeams] = useState(props.initialTeams);
	const [numProtected, setNumProtected] = useState(
		props.initialNumProtectedPlayers,
	);
	const [numPerTeam, setNumPerTeam] = useState(props.initialNumPerTeam);
	return {
		teams,
		numProtected,
		numPerTeam,
		setTeams,
		setNumProtected,
		setNumPerTeam,
	};
};

const useSetup = (props: Props) => {
	const { run, busy } = useAction();
	const values = useSetupValues(props);
	const save = (setup: Setup) =>
		run(() => toWorker("main", "updateExpansionDraftSetup", setup));
	const changeTeams = async (next: ExpansionDraftSetupTeam[]) => {
		const setup = setupOf(props, next);
		values.setTeams(next);
		values.setNumProtected(setup.numProtectedPlayers);
		values.setNumPerTeam(setup.numPerTeam);
		await save(setup);
	};
	const changeProtected = (value: string) => {
		values.setNumProtected(value);
		return save({ numProtectedPlayers: value });
	};
	const changePerTeam = (value: string) => {
		values.setNumPerTeam(value);
		return save({ numPerTeam: value });
	};
	return { busy, run, ...values, changeTeams, changeProtected, changePerTeam };
};

type SetupState = ReturnType<typeof useSetup>;

const useLockedSettings = (
	props: Props,
	setup: SetupState,
	godMode: boolean,
) => {
	const { teams, numProtected, changeProtected } = setup;
	const locked = teams.some((t) => t.takeControl) && !godMode;
	const lockedValue = String(props.defaultNumProtectedPlayers - teams.length);
	useEffect(() => {
		if (locked && numProtected !== lockedValue) {
			void changeProtected(lockedValue);
		}
	}, [locked, numProtected, lockedValue, changeProtected]);
	return locked;
};

const addTeam = async (
	props: Props,
	setup: SetupState,
	abbrev: string,
	reset: () => void,
) => {
	const found = props.builtInTeams.find(
		(t) => t.abbrev !== BLANK_TEAM && t.abbrev === abbrev,
	);
	const next = helpers.deepCopy(found ?? blankTeam(props.divs));
	await setup.changeTeams([...setup.teams, next]);
	reset();
};

const useTeamEdits = (
	props: Props,
	setup: SetupState,
	multiTeamMode: boolean,
) => {
	const { teams, changeTeams } = setup;
	const [addAbbrev, setAddAbbrev] = useState(BLANK_TEAM);
	const edit = (i: number, field: string, value: string) =>
		changeTeams(
			teams.map((t, j) => (j === i ? setTeamFormValue(t, field, value) : t)),
		);
	const toggleControl = (i: number, checked: boolean) =>
		changeTeams(withControl(teams, i, checked, multiTeamMode));
	const remove = (i: number) => changeTeams(teams.filter((_, j) => j !== i));
	const add = () =>
		addTeam(props, setup, addAbbrev, () => setAddAbbrev(BLANK_TEAM));
	return { addAbbrev, setAddAbbrev, edit, toggleControl, remove, add };
};

const advanceToProtection = async () => {
	const errors = await toWorker("main", "advanceToPlayerProtection", undefined);
	if (errors) {
		throw new Error(`- ${errors.join("<br>- ")}`);
	}
};

export const useExpansionDraftState = (props: Props) => {
	const { godMode, userTids } = useLocal(["godMode", "userTids"]);
	const multiTeamMode = userTids.length > 1;
	const setup = useSetup(props);
	const locked = useLockedSettings(props, setup, godMode);
	const edits = useTeamEdits(props, setup, multiTeamMode);
	const advance = () =>
		setup.run(advanceToProtection, { keepProcessingOnSuccess: true });
	return { ...setup, ...edits, godMode, multiTeamMode, locked, advance };
};

export type ExpansionDraftState = ReturnType<typeof useExpansionDraftState>;
