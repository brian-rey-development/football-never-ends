import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import type { Dispatch, FormEvent } from "react";
import { PHASE } from "../../../common/constants.ts";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { Action } from "./index.tsx";

type Props = {
	dispatch: Dispatch<Action>;
	phase: Phase;
	saving: boolean;
};

const AddRemove = ({ dispatch, phase, saving }: Props) => {
	const validPhases: Phase[] = [
		PHASE.PRESEASON,
		PHASE.AFTER_DRAFT,
		PHASE.RESIGN_PLAYERS,
		PHASE.FREE_AGENCY,
	];
	const phaseDisabled = !validPhases.includes(phase);

	const addTeam = async (e: FormEvent) => {
		e.preventDefault();
		dispatch({
			type: "startSaving",
		});
		const t = await toWorker("main", "addTeam", undefined);
		dispatch({
			type: "addTeam",
			team: t,
		});
		showNotification({
			type: "success",
			text: copy.manageTeams.addRemove.added,
		});
		dispatch({
			type: "doneSaving",
		});
	};

	return (
		<>
			{phaseDisabled ? (
				<p className="text-danger">{copy.manageTeams.addRemove.phaseWarning}</p>
			) : null}
			<div className="row">
				<div className="col-sm">
					<h2>{copy.manageTeams.addRemove.addTitle}</h2>
					<p>{copy.manageTeams.addRemove.addIntro}</p>
					<p>
						{richInline(copy.manageTeams.addRemove.expansionBetter, {
							link: (
								<a href={helpers.leagueUrl(["expansion_draft"])}>
									{copy.manageTeams.addRemove.expansionDraft}
								</a>
							),
						})}
					</p>

					<form onSubmit={addTeam}>
						<button
							type="submit"
							className="btn btn-primary mb-3"
							disabled={phaseDisabled || saving}
						>
							{copy.manageTeams.addRemove.addButton}
						</button>
					</form>
				</div>
				<div className="col-sm">
					<h2>{copy.manageTeams.addRemove.removeTitle}</h2>

					<p>{richInline(copy.manageTeams.addRemove.disableHow)}</p>
					<p>{copy.manageTeams.addRemove.disableEffect}</p>
					<p>
						{richInline(copy.manageTeams.addRemove.historyKept, {
							link: (
								<a href={helpers.leagueUrl(["expansion_draft"])}>
									{copy.manageTeams.addRemove.expansionDraft}
								</a>
							),
						})}
					</p>
				</div>
			</div>
		</>
	);
};

export default AddRemove;
