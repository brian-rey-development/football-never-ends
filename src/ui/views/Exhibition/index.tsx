import { toolPage } from "../../components/ToolFrame.tsx";
import type { View } from "@fne/contract";
import useTitleBar from "../../hooks/useTitleBar.tsx";
import { ActionButton } from "../../components/ActionButton.tsx";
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

const TEAMS_MAX_WIDTH = 700;

const NoLeaguesMessage = ({ usable }: { usable: boolean }) => (
	<p>
		{usable
			? richInline(copy.exhibition.noLeagues, {
					link: <a href="/new_league">{copy.exhibition.createLeague}</a>,
				})
			: richInline(copy.exhibition.noUsableLeagues, {
					link: <a href="/new_league">{copy.exhibition.createNewLeague}</a>,
				})}
	</p>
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
	className,
}: {
	state: ExhibitionState;
	slot: 1 | 0;
	realTeamInfo: View<"exhibition">["realTeamInfo"];
	className: string;
}) => (
	<div className={className}>
		<h2>{getHeading(state, slot)}</h2>
		<SelectTeam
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
	</div>
);

const SimForm = ({ state }: { state: ExhibitionState }) => (
	<form
		onSubmit={async (event) => {
			event.preventDefault();

			await state.simulate();
		}}
	>
		<GameAttributesPicker {...state} />

		<GameOptions {...state} />

		<ActionButton
			disabled={state.loadingTeams}
			processing={state.simmingGame}
			processingText="Simming"
			size="lg"
			type="submit"
		>
			{copy.exhibition.simGame}
		</ActionButton>
	</form>
);

const Exhibition = ({ defaultSettings, realTeamInfo }: View<"exhibition">) => {
	const state = useExhibitionState(defaultSettings);

	useTitleBar({
		hideBar: true,
		title: copy.exhibition.pageTitle,
		hideNewWindow: true,
	});

	if (state.leagues?.length === 0) {
		return <NoLeaguesMessage usable />;
	}

	if (state.noUsableLeagues) {
		return <NoLeaguesMessage usable={false} />;
	}

	return (
		<div className="d-lg-flex">
			<div
				className="row gx-5 mb-4 mb-lg-0 me-lg-4 flex-shrink-0"
				style={{ maxWidth: TEAMS_MAX_WIDTH, width: "100%" }}
			>
				<TeamSlot
					state={state}
					slot={1}
					realTeamInfo={realTeamInfo}
					className="col-12 col-sm-6"
				/>
				<TeamSlot
					state={state}
					slot={0}
					realTeamInfo={realTeamInfo}
					className="col-12 col-sm-6 mt-3 mt-sm-0"
				/>
			</div>

			<SimForm state={state} />

			<CustomizeDialog state={state} defaultSettings={defaultSettings} />
		</div>
	);
};

export default toolPage(Exhibition, {
	context: "Tools",
	title: copy.exhibition.pageTitle,
	details: ["Play any two teams from any league or season. Nothing counts"],
});
