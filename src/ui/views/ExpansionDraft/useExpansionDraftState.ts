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

const withSingleControl = (
	teams: ExpansionDraftSetupTeam[],
	index: number,
	multiTeamMode: boolean,
) =>
	teams.map((t, j) => ({
		...t,
		takeControl: multiTeamMode ? j === index || t.takeControl : j === index,
	}));

const useSetup = (props: Props) => {
	const { run, busy } = useAction();
	const [teams, setTeams] = useState(props.initialTeams);
	const [numProtected, setNumProtected] = useState(
		props.initialNumProtectedPlayers,
	);
	const [numPerTeam, setNumPerTeam] = useState(props.initialNumPerTeam);
	const save = (setup: Setup) =>
		run(() => toWorker("main", "updateExpansionDraftSetup", setup));
	const changeTeams = async (next: ExpansionDraftSetupTeam[]) => {
		const protectedCount = String(
			clamp(props.defaultNumProtectedPlayers - next.length, 0, Infinity),
		);
		const perTeam = String(
			helpers.getExpansionDraftMinimumPlayersPerActiveTeam(
				next.length,
				props.minRosterSize,
				props.numActiveTeams,
			),
		);
		setTeams(next);
		setNumProtected(protectedCount);
		setNumPerTeam(perTeam);
		await save({
			numProtectedPlayers: protectedCount,
			numPerTeam: perTeam,
			teams: next,
		});
	};
	const changeProtected = async (value: string) => {
		setNumProtected(value);
		await save({ numProtectedPlayers: value });
	};
	const changePerTeam = async (value: string) => {
		setNumPerTeam(value);
		await save({ numPerTeam: value });
	};
	return {
		busy,
		run,
		teams,
		numProtected,
		numPerTeam,
		changeTeams,
		changeProtected,
		changePerTeam,
	};
};

export const useExpansionDraftState = (props: Props) => {
	const { godMode, userTids } = useLocal(["godMode", "userTids"]);
	const multiTeamMode = userTids.length > 1;
	const setup = useSetup(props);
	const { teams, changeTeams } = setup;
	const [addAbbrev, setAddAbbrev] = useState(BLANK_TEAM);
	const locked = teams.some((t) => t.takeControl) && !godMode;
	const lockedValue = String(props.defaultNumProtectedPlayers - teams.length);
	const { numProtected, changeProtected } = setup;
	useEffect(() => {
		if (locked && numProtected !== lockedValue) {
			void changeProtected(lockedValue);
		}
	}, [locked, numProtected, lockedValue, changeProtected]);
	const edit = (i: number, field: string, value: string) =>
		changeTeams(
			teams.map((t, j) => (j === i ? setTeamFormValue(t, field, value) : t)),
		);
	const toggleControl = (i: number, checked: boolean) =>
		changeTeams(
			checked
				? withSingleControl(teams, i, multiTeamMode)
				: teams.map((t, j) => (j === i ? { ...t, takeControl: false } : t)),
		);
	const remove = (i: number) => changeTeams(teams.filter((_, j) => j !== i));
	const add = async () => {
		const found = props.builtInTeams.find(
			(t) => t.abbrev !== BLANK_TEAM && t.abbrev === addAbbrev,
		);
		await changeTeams([
			...teams,
			helpers.deepCopy(found ?? blankTeam(props.divs)),
		]);
		setAddAbbrev(BLANK_TEAM);
	};
	const advance = () =>
		setup.run(
			async () => {
				const errors = await toWorker(
					"main",
					"advanceToPlayerProtection",
					undefined,
				);
				if (errors) {
					throw new Error(`- ${errors.join("<br>- ")}`);
				}
			},
			{ keepProcessingOnSuccess: true },
		);
	return {
		...setup,
		godMode,
		multiTeamMode,
		locked,
		addAbbrev,
		setAddAbbrev,
		edit,
		toggleControl,
		remove,
		add,
		advance,
	};
};

export type ExpansionDraftState = ReturnType<typeof useExpansionDraftState>;
