import type { View } from "@fne/contract";
import {
	Button,
	EmptyState,
	Grid,
	Page,
	PageHeader,
	Panel,
	Stack,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { CustomizeDialog } from "./CustomizeDialog.tsx";
import { GameAttributesPicker } from "./GameAttributesPicker.tsx";
import { GameOptions } from "./GameOptions.tsx";
import { SelectTeam } from "./SelectTeam.tsx";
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
		disabled={state.loadingTeams || state.simmingGame}
		onClick={() => void state.simulate()}
	>
		{state.simmingGame ? copy.exhibition.simming : copy.exhibition.simGame}
	</Button>
);

const SettingsPanel = ({ state }: { state: ExhibitionState }) => (
	<Panel title={copy.exhibition.gameSimSettings} span={12}>
		<Stack gap="sm">
			<GameAttributesPicker {...state} />
			<GameOptions {...state} />
		</Stack>
	</Panel>
);

const Exhibition = ({ defaultSettings, realTeamInfo }: View<"exhibition">) => {
	const state = useExhibitionState(defaultSettings);

	if (state.leagues?.length === 0) {
		return <NoLeaguesMessage usable />;
	}

	if (state.noUsableLeagues) {
		return <NoLeaguesMessage usable={false} />;
	}

	return (
		<Page>
			<PageHeader
				title={copy.exhibition.pageTitle}
				meta={copy.exhibition.details}
				actions={<SimButton state={state} />}
			/>
			<Grid>
				<TeamSlot state={state} slot={1} realTeamInfo={realTeamInfo} />
				<TeamSlot state={state} slot={0} realTeamInfo={realTeamInfo} />
				<SettingsPanel state={state} />
			</Grid>
			<CustomizeDialog state={state} defaultSettings={defaultSettings} />
		</Page>
	);
};

export default Exhibition;
