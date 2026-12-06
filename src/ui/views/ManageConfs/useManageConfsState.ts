import { useReducer, useState } from "react";
import type { View } from "@fne/contract";
import {
	DEFAULT_JERSEY,
	DEFAULT_STADIUM_CAPACITY,
	DEFAULT_TEAM_COLORS,
	PHASE,
} from "../../../common/constants.ts";
import type { NewLeagueTeamWithoutRank } from "../../../common/newLeagueTypes.ts";
import { copy, fill } from "../../copy.ts";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { useAction } from "../../util/useAction.ts";
import { getAbbrevsUsedMultipleTimes } from "../NewLeague/CustomizeTeams/confsDivsTeams.ts";
import { makeReducer } from "../NewLeague/CustomizeTeams/reducer.ts";

const savedText = (actualPhase: number) =>
	actualPhase >= PHASE.PLAYOFFS
		? `${copy.manageConfs.saved}<br /><br />${copy.manageTeams.nextSeasonWarning}`
		: copy.manageConfs.saved;

export const useManageConfsState = ({
	actualPhase,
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

	const abbrevsUsedMultipleTimes = getAbbrevsUsedMultipleTimes(teams);

	const save = async () => {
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
				teams: teams.map((t) => ({
					...t,
					colors: t.colors ?? DEFAULT_TEAM_COLORS,
					jersey: t.jersey ?? DEFAULT_JERSEY,
					stadiumCapacity: t.stadiumCapacity ?? DEFAULT_STADIUM_CAPACITY,
				})),
			});
			showNotification({ type: "success", text: savedText(actualPhase) });
			setDirty(false);
		});
	};

	return {
		confs,
		divs,
		teams,
		dispatch,
		saving,
		save,
		editTeam,
		setEditTeam,
		abbrevsUsedMultipleTimes,
	};
};
