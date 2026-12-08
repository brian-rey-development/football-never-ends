import { useEffect, useEffectEvent } from "react";
import { Button, Select, TeamBanner, TeamMark } from "@fne/ui";
import type { ExhibitionTeam } from "../../../common/exhibitionTypes.ts";
import { helpers } from "../../util/helpers.ts";
import { copy } from "../../copy.ts";
import { range } from "../../../common/utils.ts";
import { showNotification } from "../../util/showNotification.ts";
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
	<>
		<TeamSelect {...props} />
		<SeasonSelect {...props} />
		<LeagueSelect {...props} />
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
	</>
);

const factsOf = (t: ExhibitionTeam, healInjuries: boolean) => {
	const ovr = `${healInjuries ? t.ovrHealthy : t.ovr} ${copy.exhibition.ovr}`;
	const { seasonInfo } = t;
	if (!seasonInfo) {
		return ovr;
	}
	const record = helpers.formatRecord(seasonInfo);
	return [ovr, record, seasonInfo.roundsWonText].filter(Boolean).join(", ");
};

// A new number means both sides were asked to draw again
const useShuffle = (shuffle: number, randomize: () => Promise<void>) => {
	const draw = useEffectEvent(() => void randomize());
	useEffect(() => {
		if (shuffle > 0) {
			draw();
		}
	}, [shuffle]);
};

const bannerOf = (t: ExhibitionTeam | undefined, healInjuries: boolean) => ({
	color: t?.colors?.[0],
	trim: t?.colors?.[1],
	logo: t ? <TeamMark team={{ ...t, color: t.colors?.[0] }} size="lg" /> : null,
	city: t?.region ?? copy.exhibition.loading,
	name: t?.name ?? "",
	facts: t ? factsOf(t, healInjuries) : "",
});

export const SelectTeam = ({
	end,
	heading,
	portrait,
	shuffle,
	disabled,
	healInjuries,
	leagues,
	...stateArgs
}: SelectTeamArgs & {
	end: "left" | "right";
	heading: string;
	portrait: string | undefined;
	shuffle: number;
	disabled: boolean;
	healInjuries: boolean;
}) => {
	const state = useSelectTeamState({ leagues, ...stateArgs });
	useShuffle(shuffle, state.randomize);

	return (
		<TeamBanner
			end={end}
			label={heading}
			portrait={portrait}
			{...bannerOf(state.selected, healInjuries)}
		>
			<TeamControls
				{...state}
				disabled={disabled}
				healInjuries={healInjuries}
				leagues={leagues}
			/>
		</TeamBanner>
	);
};
