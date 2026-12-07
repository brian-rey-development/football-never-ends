import { Fragment } from "react";
import {
	ExplorerLayout,
	FilterBar,
	Notice,
	SearchField,
	TextLink,
	useViewState,
} from "@fne/ui";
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
import { AddTeam } from "./AddTeam.tsx";
import { TeamsPanel } from "./TeamsPanel.tsx";
import { useManageTeamsState } from "./useManageTeamsState.ts";

const ExpansionLink = () => (
	<TextLink href={helpers.leagueUrl(["expansion_draft"])}>
		{copy.manageTeams.addRemove.expansionDraft}
	</TextLink>
);

const contextOf = (godMode: boolean, phase: Phase) => {
	const lines = [
		godMode
			? richInline(copy.manageTeams.addRemove.disable, {
					link: <ExpansionLink />,
				})
			: richInline(copy.manageTeams.godModeHint, {
					link: (
						<TextLink href={helpers.leagueUrl(["god_mode"])}>
							{copy.manageTeams.godMode}
						</TextLink>
					),
				}),
		phase >= PHASE.PLAYOFFS ? copy.manageTeams.nextSeasonWarning : null,
	].filter((line) => line !== null);
	return lines.map((line, i) => (
		<Fragment key={i}>
			{i > 0 ? " " : null}
			{line}
		</Fragment>
	));
};

const ManageTeams = (props: View<"manageTeams">) => {
	const { godMode, phase } = useLocal(["godMode", "phase"]);
	const state = useManageTeamsState(props.teams, phase);
	const [query, setQuery] = useViewState("query", "");
	const T = copy.manageTeams;
	const pending = props.autoRelocate;

	return (
		<ExplorerLayout
			header={{
				title: T.title,
				meta: pending ? undefined : contextOf(godMode, phase),
				facts: pending
					? undefined
					: [
							{ label: T.facts.teams, value: state.teams.length },
							{
								label: T.facts.active,
								value: state.teams.filter((t) => !t.disabled).length,
							},
						],
				actions: pending ? undefined : (
					<AddTeam
						dispatch={state.dispatch}
						phase={phase}
						saving={state.saving}
						godMode={godMode}
					/>
				),
			}}
			filters={
				pending ? undefined : (
					<FilterBar
						search={
							<SearchField
								value={query}
								onChange={setQuery}
								label={T.search.label}
								placeholder={T.search.placeholder}
							/>
						}
					/>
				)
			}
		>
			{pending ? (
				<Notice tone="warning">
					{richInline(T.relocationPending, {
						link: (
							<TextLink href={helpers.leagueUrl(["auto_relocate"])}>
								{T.relocationVote}
							</TextLink>
						),
					})}
				</Notice>
			) : (
				<TeamsPanel
					confs={props.confs}
					divs={props.divs}
					teams={state.teams}
					query={query}
					godMode={godMode}
					disableStatus={
						!godMode || !PHASES_WHERE_TEAMS_CAN_BE_DISABLED.has(phase)
					}
					saving={state.saving}
					edit={state.edit}
					onSave={state.save}
				/>
			)}
		</ExplorerLayout>
	);
};

export default ManageTeams;
