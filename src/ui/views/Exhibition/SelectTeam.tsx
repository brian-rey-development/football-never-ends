import { copy } from "../../copy.ts";
import { range } from "../../../common/utils.ts";
import { showNotification } from "../../util/showNotification.ts";
import { TeamSummary, TopPlayers } from "./TeamPreview.tsx";
import { corruptedLeagueMessage, type ExhibitionLeague } from "./types.ts";
import {
	useSelectTeamState,
	type SelectTeamArgs,
} from "./useSelectTeamState.ts";

type SelectTeamState = ReturnType<typeof useSelectTeamState>;

type ControlsProps = Pick<
	SelectTeamState,
	| "league"
	| "season"
	| "tid"
	| "teams"
	| "loadingTeams"
	| "changeLeague"
	| "changeSeason"
	| "changeTeam"
	| "randomize"
> & {
	disabled: boolean;
	healInjuries: boolean;
	leagues: ExhibitionLeague[];
};

const MAX_SEASON_SELECT_WIDTH = 75;

const LeagueSelect = ({
	league,
	leagues,
	disabled,
	changeLeague,
}: Pick<ControlsProps, "league" | "leagues" | "disabled" | "changeLeague">) => (
	<div className="mb-2">
		<select
			className="form-select"
			value={league?.lid}
			disabled={disabled || !league}
			onChange={async (event) => {
				const loaded = await changeLeague(Number.parseInt(event.target.value));
				if (!loaded) {
					showNotification({
						type: "error",
						text: corruptedLeagueMessage,
					});
				}
			}}
		>
			{leagues.map((league) => (
				<option key={league.lid} value={league.lid}>
					{league.name}
				</option>
			))}
		</select>
	</div>
);

const SeasonSelect = ({
	league,
	season,
	disabled,
	changeSeason,
}: Pick<ControlsProps, "league" | "season" | "disabled" | "changeSeason">) => (
	<select
		className="form-select"
		value={season}
		onChange={async (event) => {
			await changeSeason(Number.parseInt(event.target.value));
		}}
		disabled={disabled || !league}
		style={{
			maxWidth: MAX_SEASON_SELECT_WIDTH,
		}}
	>
		{league
			? range(league.seasonEnd, league.seasonStart - 1).map((i) => (
					<option key={i} value={i}>
						{i}
					</option>
				))
			: null}
	</select>
);

const TeamSelect = ({
	league,
	tid,
	teams,
	loadingTeams,
	disabled,
	healInjuries,
	changeTeam,
}: Pick<
	ControlsProps,
	| "league"
	| "tid"
	| "teams"
	| "loadingTeams"
	| "disabled"
	| "healInjuries"
	| "changeTeam"
>) => (
	<select
		className="form-select"
		value={teams.length === 0 ? "loading" : tid}
		onChange={(event) => {
			changeTeam(Number.parseInt(event.target.value));
		}}
		disabled={loadingTeams || disabled || !league}
	>
		{teams.map((t) => (
			<option key={t.tid} value={t.tid}>
				{t.region} {t.name} ({healInjuries ? t.ovrHealthy : t.ovr}{" "}
				{copy.exhibition.ovr})
			</option>
		))}
		{teams.length === 0 ? (
			<option value="loading">{copy.exhibition.loading}</option>
		) : null}
	</select>
);

const TeamControls = (props: ControlsProps) => (
	<form>
		<LeagueSelect {...props} />
		<div className="input-group">
			<SeasonSelect {...props} />
			<TeamSelect {...props} />
			<button
				className="btn btn-light-bordered"
				type="button"
				disabled={props.disabled || !props.league}
				onClick={async () => {
					await props.randomize();
				}}
			>
				{copy.exhibition.random}
			</button>
		</div>
	</form>
);

export const SelectTeam = ({
	disabled,
	healInjuries,
	leagues,
	...stateArgs
}: SelectTeamArgs & {
	disabled: boolean;
	healInjuries: boolean;
}) => {
	const state = useSelectTeamState({ leagues, ...stateArgs });

	return (
		<>
			<TeamControls
				{...state}
				disabled={disabled}
				healInjuries={healInjuries}
				leagues={leagues}
			/>
			<TeamSummary t={state.selected} healInjuries={healInjuries} />
			<TopPlayers
				t={state.selected}
				healInjuries={healInjuries}
				season={state.season}
			/>
		</>
	);
};
