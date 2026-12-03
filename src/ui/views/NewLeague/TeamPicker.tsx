import type { Dispatch } from "react";
import clsx from "clsx";
import { TeamMark } from "@fne/ui";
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
	<button
		className="btn btn-light-bordered"
		disabled={disabled}
		type="button"
		onClick={() => {
			const t = choice(displayedTeams);
			dispatch({ type: "setTid", tid: t.tid });
		}}
	>
		{copy.exhibition.random}
	</button>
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
	<div className="input-group mb-1">
		<select
			id="new-league-team"
			className="form-select"
			disabled={disabled}
			value={tid}
			onChange={(event) => {
				dispatch({
					type: "setTid",
					tid: Number.parseInt(event.target.value),
				});
			}}
		>
			<TeamOptions
				teams={displayedTeams}
				showLoadingIndicator={showLoadingIndicator}
			/>
		</select>
		{canEditTeams ? (
			<button
				className="btn btn-light-bordered"
				disabled={disabled}
				type="button"
				onClick={() => {
					setCurrentScreen("teams");
				}}
			>
				{copy.newLeague.editTeams}
			</button>
		) : null}
		<RandomTeamButton
			displayedTeams={displayedTeams}
			disabled={disabled}
			dispatch={dispatch}
		/>
	</div>
);

export const TeamPicker = ({
	equalizeRegions,
	...pickerProps
}: TeamPickerProps & { equalizeRegions: boolean }) => {
	const { tid, displayedTeams } = pickerProps;

	return (
		<div className="mb-3">
			<label htmlFor="new-league-team" className={clsx("form-label", false)}>
				{copy.newLeague.pickTeam}
			</label>

			<div className="ds-team-pick">
				<PickedTeamMark team={displayedTeams.find((t) => t.tid === tid)} />
				<TeamSelect {...pickerProps} />
			</div>
			{!equalizeRegions ? (
				<PopText
					className="text-body-secondary"
					tid={tid}
					teams={displayedTeams}
					numActiveTeams={displayedTeams.length}
				/>
			) : (
				<span className="text-body-secondary">
					{copy.newLeague.populationEqual}
				</span>
			)}
		</div>
	);
};
