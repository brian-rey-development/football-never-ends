import { Button, Cluster, Panel, Select, Stack } from "@fne/ui";
import { copy } from "../../copy.ts";
import { range } from "../../../common/utils.ts";
import { showNotification } from "../../util/showNotification.ts";
import { TeamLogo, TeamSummary, TopPlayers } from "./TeamPreview.tsx";
import type { ExhibitionLeague } from "./types.ts";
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

const LeagueSelect = ({
	league,
	leagues,
	disabled,
	changeLeague,
}: Pick<ControlsProps, "league" | "leagues" | "disabled" | "changeLeague">) => (
	<Select
		aria-label={copy.exhibition.league}
		value={league?.lid}
		disabled={disabled || !league}
		onChange={async (event) => {
			const loaded = await changeLeague(Number.parseInt(event.target.value));
			if (!loaded) {
				showNotification({
					type: "error",
					text: copy.exhibition.corruptedLeague,
				});
			}
		}}
	>
		{leagues.map((league) => (
			<option key={league.lid} value={league.lid}>
				{league.name}
			</option>
		))}
	</Select>
);

const SeasonSelect = ({
	league,
	season,
	disabled,
	changeSeason,
}: Pick<ControlsProps, "league" | "season" | "disabled" | "changeSeason">) => (
	<Select
		aria-label={copy.terms.season.label}
		value={season}
		onChange={async (event) => {
			await changeSeason(Number.parseInt(event.target.value));
		}}
		disabled={disabled || !league}
	>
		{league
			? range(league.seasonEnd, league.seasonStart - 1).map((i) => (
					<option key={i} value={i}>
						{i}
					</option>
				))
			: null}
	</Select>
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
	<Select
		aria-label={copy.terms.team.label}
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
	</Select>
);

const TeamControls = (props: ControlsProps) => (
	<Stack gap="sm">
		<LeagueSelect {...props} />
		<Cluster>
			<SeasonSelect {...props} />
			<TeamSelect {...props} />
			<Button
				busy={props.disabled}
				disabled={!props.league}
				reason={copy.exhibition.unavailable.noLeague}
				onClick={async () => {
					await props.randomize();
				}}
			>
				{copy.exhibition.random}
			</Button>
		</Cluster>
	</Stack>
);

export const SelectTeam = ({
	heading,
	disabled,
	healInjuries,
	leagues,
	...stateArgs
}: SelectTeamArgs & {
	heading: string;
	disabled: boolean;
	healInjuries: boolean;
}) => {
	const state = useSelectTeamState({ leagues, ...stateArgs });

	return (
		<Panel
			title={heading}
			media={state.selected ? <TeamLogo t={state.selected} /> : undefined}
			span={6}
		>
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
		</Panel>
	);
};
