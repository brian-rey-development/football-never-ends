import type { Dispatch } from "react";
import { Button } from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { copy } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { Action } from "./useManageTeamsState.ts";

const VALID_PHASES: ReadonlySet<Phase> = new Set([
	PHASE.PRESEASON,
	PHASE.AFTER_DRAFT,
	PHASE.RESIGN_PLAYERS,
	PHASE.FREE_AGENCY,
]);

type Props = {
	dispatch: Dispatch<Action>;
	phase: Phase;
	saving: boolean;
	godMode: boolean;
};

export const AddTeam = ({ dispatch, phase, saving, godMode }: Props) => {
	const phaseOk = VALID_PHASES.has(phase);
	const addTeam = async () => {
		dispatch({ type: "startSaving" });
		const team = await toWorker("main", "addTeam", undefined);
		dispatch({ type: "addTeam", team });
		showNotification({
			type: "success",
			text: copy.manageTeams.addRemove.added,
		});
		dispatch({ type: "doneSaving" });
	};
	return (
		<Button
			busy={saving}
			disabled={!godMode || !phaseOk}
			reason={
				godMode
					? copy.manageTeams.unavailable.phase
					: copy.terms.unavailable.godMode
			}
			onClick={addTeam}
		>
			{copy.manageTeams.addRemove.addButton}
		</Button>
	);
};
