import { useState } from "react";
import type { View } from "@fne/contract";
import {
	Button,
	DecisionFlowLayout,
	EmptyState,
	KickoffButton,
	Matchup,
	Page,
	PageHeader,
	Panel,
	SetupPanel,
	SetupStage,
	Versus,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { CustomizeDialog } from "./CustomizeDialog.tsx";
import { GameAttributesPicker } from "./GameAttributesPicker.tsx";
import { GameOptions } from "./GameOptions.tsx";
import { HowYouPlay } from "./HowYouPlay.tsx";
import { Introductions } from "./Introductions.tsx";
import { SelectTeam } from "./SelectTeam.tsx";
import {
	useExhibitionState,
	type ExhibitionState,
} from "./useExhibitionState.ts";
import { usePortraits } from "./usePortraits.ts";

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

type SlotProps = {
	state: ExhibitionState;
	slot: 1 | 0;
	shuffle: number;
	portrait: string | undefined;
	realTeamInfo: View<"exhibition">["realTeamInfo"];
};

const TeamSlot = ({ state, slot, realTeamInfo, ...shown }: SlotProps) => (
	<SelectTeam
		{...shown}
		end={slot === 1 ? "left" : "right"}
		heading={getHeading(state, slot)}
		disabled={state.simmingGame}
		healInjuries={state.healInjuries}
		index={slot}
		initialTeam={state.defaultState.teams?.[slot]}
		leagues={state.leaguesDefined}
		realTeamInfo={realTeamInfo}
		takenIn={state.takenBy(slot)}
		onChange={(league, t, gameAttributes) => {
			state.setTeam(slot, league, t, gameAttributes);
		}}
		onNoUsableLeagues={() => {
			state.setNoUsableLeagues(true);
		}}
	/>
);

// The two sides face each other, and one button draws them both again
const Facing = ({
	state,
	realTeamInfo,
}: Pick<SlotProps, "state" | "realTeamInfo">) => {
	const [shuffle, setShuffle] = useState(0);
	const shots = usePortraits(state.teams[1], state.teams[0]);
	const slot = (side: 1 | 0) => (
		<TeamSlot
			state={state}
			slot={side}
			shuffle={shuffle}
			portrait={shots?.[side === 1 ? 0 : 1]}
			realTeamInfo={realTeamInfo}
		/>
	);
	return (
		<Matchup
			left={slot(1)}
			middle={
				<Versus word={copy.exhibition.versus}>
					<Button
						busy={state.loadingTeams || state.simmingGame}
						onClick={() => setShuffle((n) => n + 1)}
					>
						{copy.exhibition.randomize}
					</Button>
				</Versus>
			}
			right={slot(0)}
		/>
	);
};

const Conditions = (state: ExhibitionState) => (
	<SetupPanel>
		<GameAttributesPicker {...state} />
		<GameOptions {...state} />
	</SetupPanel>
);

// Decision flow: pick the two sides, see how they match up, choose how to play it and start. Nothing here counts toward any league
const Exhibition = ({ defaultSettings, realTeamInfo }: View<"exhibition">) => {
	const state = useExhibitionState(defaultSettings);

	if (state.leagues?.length === 0) {
		return <NoLeaguesMessage usable />;
	}

	if (state.noUsableLeagues) {
		return <NoLeaguesMessage usable={false} />;
	}

	return (
		<SetupStage>
			<DecisionFlowLayout
				wide
				header={{
					title: copy.exhibition.pageTitle,
					meta: copy.exhibition.details,
				}}
			>
				<Facing state={state} realTeamInfo={realTeamInfo} />
				<Introductions
					left={state.teams[1]?.t}
					right={state.teams[0]?.t}
					healed={state.healInjuries}
				/>
				<HowYouPlay {...state} />
				<Conditions {...state} />
				<KickoffButton
					busy={state.loadingTeams || state.simmingGame}
					onClick={() => void state.simulate()}
				>
					{state.simmingGame
						? copy.exhibition.simming
						: copy.exhibition.simGame}
				</KickoffButton>
			</DecisionFlowLayout>
			<CustomizeDialog state={state} defaultSettings={defaultSettings} />
		</SetupStage>
	);
};

export default Exhibition;
