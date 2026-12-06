import type { Dispatch } from "react";
import {
	Button,
	Cluster,
	FormField,
	Grow,
	InputGroup,
	Select,
	TeamMark,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { PopText } from "../../components/PopText.tsx";
import { choice } from "../../../common/random.ts";
import { orderBy } from "../../../common/utils.ts";
import type { NewLeagueTeam } from "../../../common/newLeagueTypes.ts";
import type { Screen } from "./animation.ts";
import type { Action } from "./newLeagueReducer.ts";

// The picked team's logo beside the team menu, so the choice reads as a team and not a line of text
const PickedTeamMark = ({ team }: { team: NewLeagueTeam | undefined }) =>
	team ? (
		<TeamMark
			team={{
				abbrev: team.abbrev,
				imgURL: team.imgURL,
				imgURLSmall: team.imgURLSmall,
				color: team.colors?.[0],
			}}
			size="lg"
		/>
	) : null;

type TeamPickerProps = {
	tid: number;
	displayedTeams: NewLeagueTeam[];
	canEditTeams: boolean;
	disabled: boolean;
	showLoadingIndicator: boolean;
	dispatch: Dispatch<Action>;
	setCurrentScreen: (screen: Screen) => void;
};

const teamOptionText = (t: NewLeagueTeam) =>
	`${t.region} ${t.name}${t.season !== undefined ? ` (${t.season})` : ""}`;

const TeamOptions = ({
	teams,
	showLoadingIndicator,
}: {
	teams: NewLeagueTeam[];
	showLoadingIndicator: boolean;
}) =>
	orderBy(teams, ["region", "name"]).map((t) => (
		<option key={t.tid} value={t.tid}>
			{showLoadingIndicator ? copy.exhibition.loading : teamOptionText(t)}
		</option>
	));

const RandomTeamButton = ({
	displayedTeams,
	disabled,
	dispatch,
}: Pick<TeamPickerProps, "displayedTeams" | "disabled" | "dispatch">) => (
	<Button
		disabled={disabled}
		onClick={() => {
			const t = choice(displayedTeams);
			dispatch({ type: "setTid", tid: t.tid });
		}}
	>
		{copy.exhibition.random}
	</Button>
);

const TeamSelect = ({
	tid,
	displayedTeams,
	canEditTeams,
	disabled,
	showLoadingIndicator,
	dispatch,
	setCurrentScreen,
}: TeamPickerProps) => (
	<InputGroup>
		<Select
			id="new-league-team"
			disabled={disabled}
			value={tid}
			onChange={(event) =>
				dispatch({
					type: "setTid",
					tid: Number.parseInt(event.target.value),
				})
			}
		>
			<TeamOptions
				teams={displayedTeams}
				showLoadingIndicator={showLoadingIndicator}
			/>
		</Select>
		{canEditTeams ? (
			<Button disabled={disabled} onClick={() => setCurrentScreen("teams")}>
				{copy.newLeague.editTeams}
			</Button>
		) : null}
		<RandomTeamButton
			displayedTeams={displayedTeams}
			disabled={disabled}
			dispatch={dispatch}
		/>
	</InputGroup>
);

const Population = ({
	equalizeRegions,
	tid,
	displayedTeams,
}: Pick<TeamPickerProps, "tid" | "displayedTeams"> & {
	equalizeRegions: boolean;
}) =>
	equalizeRegions ? (
		copy.newLeague.populationEqual
	) : (
		<PopText
			tid={tid}
			teams={displayedTeams}
			numActiveTeams={displayedTeams.length}
		/>
	);

export const TeamPicker = ({
	equalizeRegions,
	...pickerProps
}: TeamPickerProps & { equalizeRegions: boolean }) => {
	const { tid, displayedTeams } = pickerProps;

	return (
		<FormField
			label={copy.newLeague.pickTeam}
			htmlFor="new-league-team"
			hint={
				<Population
					equalizeRegions={equalizeRegions}
					tid={tid}
					displayedTeams={displayedTeams}
				/>
			}
		>
			<Cluster gap="sm">
				<PickedTeamMark team={displayedTeams.find((t) => t.tid === tid)} />
				<Grow>
					<TeamSelect {...pickerProps} />
				</Grow>
			</Cluster>
		</FormField>
	);
};
