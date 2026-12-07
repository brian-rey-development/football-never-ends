import { useMemo } from "react";
import { processEvents } from "../../util/scoringSummary.tsx";
import { Grid, GridColumn, Panel } from "@fne/ui";
import { copy } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { GameLeaders } from "../LiveGame/Leaders.tsx";
import { SavedComparison } from "./Comparison.tsx";
import { scoreFlow, type LogView, type SavedGame } from "./model.ts";
import { GameFlow } from "./GameFlow.tsx";
import { SavedScoring } from "./Scoring.tsx";

const PANELS = copy.liveGame.matchCenter.panels;

const FlowPanel = ({ game }: { game: SavedGame }) => {
	const { quarterLength } = useLocal(["quarterLength"]);
	const flow = useMemo(
		() =>
			scoreFlow(
				processEvents(game.scoringSummary, game.numPeriods),
				game.numPeriods,
				quarterLength,
			),
		[game.scoringSummary, game.numPeriods, quarterLength],
	);
	return (
		<Panel title={copy.gameLog.flow.title} span={12}>
			<GameFlow flow={flow} teams={game.teams} numPeriods={game.numPeriods} />
		</Panel>
	);
};

// What happened in a finished game at a glance: who led and when, every score, how the teams compare and who led them
export const Overview = ({
	game,
	pictures,
}: {
	game: SavedGame;
	pictures: LogView["extras"]["pictures"];
}) => (
	<Grid>
		<FlowPanel game={game} />
		<GridColumn span={6}>
			<Panel title={copy.liveGame.scoring.title} flush>
				<SavedScoring game={game} />
			</Panel>
		</GridColumn>
		<GridColumn span={6}>
			<Panel title={copy.gameLog.teamStats} flush>
				<SavedComparison game={game} />
			</Panel>
			<Panel title={copy.liveGame.scoring.title} flush>
				<SavedScoring game={game} />
			</Panel>
			<Panel title={PANELS.gameLeaders}>
				<GameLeaders teams={game.teams} pictures={pictures} />
			</Panel>
		</GridColumn>
	</Grid>
);
