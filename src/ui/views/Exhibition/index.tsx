import type { View } from "@fne/contract";
import {
	Button,
	DecisionFlowLayout,
	EmptyState,
	FormGrid,
	Page,
	PageHeader,
	Panel,
	SectionHeading,
	Stack,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { CustomizeDialog } from "./CustomizeDialog.tsx";
import { GameAttributesPicker } from "./GameAttributesPicker.tsx";
import { GameOptions } from "./GameOptions.tsx";
import { EngineOptions } from "./EngineOptions.tsx";
import { SelectTeam } from "./SelectTeam.tsx";
import { TopPlayers } from "./TeamPreview.tsx";
import {
	useExhibitionState,
	type ExhibitionState,
} from "./useExhibitionState.ts";

const NoLeaguesMessage = ({ usable }: { usable: boolean }) => (
	<Page>
		<PageHeader title={copy.exhibition.pageTitle} />
		<Panel>
			<EmptyState>
				{usable
					? richInline(copy.exhibition.noLeagues, {
							link: <a href="/new_league">{copy.exhibition.createLeague}</a>,
						})
					: richInline(copy.exhibition.noUsableLeagues, {
							link: <a href="/new_league">{copy.exhibition.createNewLeague}</a>,
						})}
			</EmptyState>
		</Panel>
	</Page>
);

const getHeading = (
	{ neutralSite, swapHomeAway }: ExhibitionState,
	slot: 1 | 0,
) => {
	if (neutralSite) {
		return slot === 1 ? copy.exhibition.team1 : copy.exhibition.team2;
	}
	if (slot === 1) {
		return swapHomeAway ? copy.exhibition.home : copy.exhibition.away;
	}
	return swapHomeAway ? copy.exhibition.away : copy.exhibition.home;
};

const TeamSlot = ({
	state,
	slot,
	realTeamInfo,
}: {
	state: ExhibitionState;
	slot: 1 | 0;
	realTeamInfo: View<"exhibition">["realTeamInfo"];
}) => (
	<SelectTeam
		heading={getHeading(state, slot)}
		disabled={state.simmingGame}
		healInjuries={state.healInjuries}
		index={slot}
		initialTeam={state.defaultState.teams?.[slot]}
		leagues={state.leaguesDefined}
		realTeamInfo={realTeamInfo}
		onChange={(league, t, gameAttributes) => {
			state.setTeam(slot, league, t, gameAttributes);
		}}
		onNoUsableLeagues={() => {
			state.setNoUsableLeagues(true);
		}}
	/>
);

const SimButton = ({ state }: { state: ExhibitionState }) => (
	<Button
		variant="primary"
		busy={state.loadingTeams || state.simmingGame}
		onClick={() => void state.simulate()}
	>
		{state.simmingGame ? copy.exhibition.simming : copy.exhibition.simGame}
	</Button>
);

const KeyPlayers = ({
	state,
	slot,
}: {
	state: ExhibitionState;
	slot: 1 | 0;
}) => {
	const t = state.teams[slot]?.t;
	return (
		<Stack gap="sm">
			<SectionHeading>
				{t
					? fill(copy.exhibition.keyPlayers, {
							team: `${t.region} ${t.name}`,
							season: t.season,
						})
					: getHeading(state, slot)}
			</SectionHeading>
			<TopPlayers
				t={t}
				healInjuries={state.healInjuries}
				season={t?.season ?? 0}
			/>
		</Stack>
	);
};

const Settings = ({ state }: { state: ExhibitionState }) => (
	<Stack gap="sm">
		<SectionHeading>{copy.exhibition.gameSimSettings}</SectionHeading>
		<GameAttributesPicker {...state} />
		<GameOptions {...state} />
		<EngineOptions {...state} />
	</Stack>
);

// Decision flow: pick the two sides and the conditions, see who plays for each, then sim. Nothing here counts toward any league
const Exhibition = ({ defaultSettings, realTeamInfo }: View<"exhibition">) => {
	const state = useExhibitionState(defaultSettings);

	if (state.leagues?.length === 0) {
		return <NoLeaguesMessage usable />;
	}

	if (state.noUsableLeagues) {
		return <NoLeaguesMessage usable={false} />;
	}

	return (
		<>
			<DecisionFlowLayout
				header={{
					title: copy.exhibition.pageTitle,
					context: copy.exhibition.details,
				}}
				title={copy.exhibition.matchupTitle}
				actions={<SimButton state={state} />}
			>
				<Stack gap="lg">
					<FormGrid columns={2}>
						<TeamSlot state={state} slot={1} realTeamInfo={realTeamInfo} />
						<TeamSlot state={state} slot={0} realTeamInfo={realTeamInfo} />
					</FormGrid>
					<KeyPlayers state={state} slot={1} />
					<KeyPlayers state={state} slot={0} />
					<Settings state={state} />
				</Stack>
			</DecisionFlowLayout>
			<CustomizeDialog state={state} defaultSettings={defaultSettings} />
		</>
	);
};

export default Exhibition;
