import type { Dispatch } from "react";
import { Button, Notice, Panel, Stack, TextLink } from "@fne/ui";
import { PHASE } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { richInline } from "../../util/richText.tsx";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import type { Action } from "./useManageTeamsState.ts";

type Props = {
	dispatch: Dispatch<Action>;
	phase: Phase;
	saving: boolean;
};

const VALID_PHASES: ReadonlySet<Phase> = new Set([
	PHASE.PRESEASON,
	PHASE.AFTER_DRAFT,
	PHASE.RESIGN_PLAYERS,
	PHASE.FREE_AGENCY,
]);

const text = copy.manageTeams.addRemove;

const ExpansionLink = () => (
	<TextLink href={helpers.leagueUrl(["expansion_draft"])}>
		{text.expansionDraft}
	</TextLink>
);

const AddRemove = ({ dispatch, phase, saving }: Props) => {
	const phaseDisabled = !VALID_PHASES.has(phase);

	const addTeam = async () => {
		dispatch({ type: "startSaving" });
		const team = await toWorker("main", "addTeam", undefined);
		dispatch({ type: "addTeam", team });
		showNotification({ type: "success", text: text.added });
		dispatch({ type: "doneSaving" });
	};

	return (
		<>
			<Panel
				span={6}
				title={text.addTitle}
				actions={
					<Button
						variant="primary"
						busy={saving}
						disabled={phaseDisabled}
						reason={copy.manageTeams.unavailable.phase}
						onClick={addTeam}
					>
						{text.addButton}
					</Button>
				}
			>
				<Stack gap="sm">
					{phaseDisabled ? (
						<Notice tone="warning">{text.phaseWarning}</Notice>
					) : null}
					<p>{text.addIntro}</p>
					<p>{richInline(text.expansionBetter, { link: <ExpansionLink /> })}</p>
				</Stack>
			</Panel>
			<Panel span={6} title={text.removeTitle}>
				<Stack gap="sm">
					<p>{richInline(text.disableHow)}</p>
					<p>{text.disableEffect}</p>
					<p>{richInline(text.historyKept, { link: <ExpansionLink /> })}</p>
				</Stack>
			</Panel>
		</>
	);
};

export default AddRemove;
