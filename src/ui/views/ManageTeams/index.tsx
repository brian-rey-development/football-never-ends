import { Fragment } from "react";
import { Grid, Page, PageHeader, TextLink } from "@fne/ui";
import type { View } from "@fne/contract";
import {
	PHASE,
	PHASES_WHERE_TEAMS_CAN_BE_DISABLED,
} from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { useLocal } from "../../util/local.ts";
import { richInline } from "../../util/richText.tsx";
import AddRemove from "./AddRemove.tsx";
import { TeamsPanel } from "./TeamsPanel.tsx";
import { useManageTeamsState } from "./useManageTeamsState.ts";

export const nextSeasonWarning = copy.manageTeams.nextSeasonWarning;

const metaOf = (godMode: boolean, phase: Phase) => {
	const lines = [
		godMode
			? null
			: richInline(copy.manageTeams.godModeHint, {
					link: (
						<TextLink href={helpers.leagueUrl(["god_mode"])}>
							{copy.manageTeams.godMode}
						</TextLink>
					),
				}),
		phase >= PHASE.PLAYOFFS ? nextSeasonWarning : null,
	].filter((line) => line !== null);
	return lines.length === 0
		? undefined
		: lines.map((line, i) => (
				<Fragment key={i}>
					{i > 0 ? " " : null}
					{line}
				</Fragment>
			));
};

const ManageTeams = (props: View<"manageTeams">) => {
	const { godMode, phase } = useLocal(["godMode", "phase"]);
	const state = useManageTeamsState(props.teams, phase);

	if (props.autoRelocate) {
		return (
			<Page>
				<PageHeader
					title={copy.manageTeams.title}
					meta={richInline(copy.manageTeams.relocationPending, {
						link: (
							<TextLink href={helpers.leagueUrl(["auto_relocate"])}>
								{copy.manageTeams.relocationVote}
							</TextLink>
						),
					})}
				/>
			</Page>
		);
	}

	return (
		<Page>
			<PageHeader
				title={copy.manageTeams.title}
				meta={metaOf(godMode, phase)}
			/>
			<Grid>
				{godMode ? (
					<AddRemove
						dispatch={state.dispatch}
						phase={phase}
						saving={state.saving}
					/>
				) : null}
				<TeamsPanel
					confs={props.confs}
					divs={props.divs}
					teams={state.teams}
					godMode={godMode}
					disableStatus={
						!godMode || !PHASES_WHERE_TEAMS_CAN_BE_DISABLED.has(phase)
					}
					saving={state.saving}
					edit={state.edit}
					onSave={state.save}
				/>
			</Grid>
		</Page>
	);
};

export default ManageTeams;
