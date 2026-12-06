import { Table, TeamMark, Text, type Column, type MarkTeam } from "@fne/ui";
import { processEvents } from "../../util/scoringSummary.tsx";
import { copy, fill } from "../../copy.ts";
import { quarterText, type SavedGame } from "./model.ts";

type Entry = ReturnType<typeof processEvents>[number];

const markOf = ({
	abbrev,
	imgURL,
	imgURLSmall,
	colors,
}: SavedGame["teams"][number]): MarkTeam => ({
	abbrev,
	imgURL,
	imgURLSmall,
	color: colors[0],
});

const columnsOf = (game: SavedGame): Column<Entry>[] => [
	{
		key: "quarter",
		label: copy.gameLog.scoring.quarter,
		align: "left",
		cell: (entry) => quarterText(entry.quarter),
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (entry) => <TeamMark team={markOf(game.teams[entry.t])} size="sm" />,
	},
	{
		key: "play",
		label: copy.gameLog.scoring.play,
		align: "left",
		fill: true,
		wrap: true,
		cell: (entry) => (
			<Text tone={entry.noPoints ? "muted" : undefined}>{entry.text}</Text>
		),
	},
	{
		key: "score",
		label: fill(copy.gameLog.scoring.score, {
			away: game.teams[1].abbrev,
			home: game.teams[0].abbrev,
		}),
		cell: (entry) => `${entry.score[1]}–${entry.score[0]}`,
	},
];

// Same list as the live Match Center, built from the summary a saved game keeps instead of its plays
export const SavedScoring = ({ game }: { game: SavedGame }) => (
	<Table
		columns={columnsOf(game)}
		rows={processEvents(game.scoringSummary, game.numPeriods)}
		rowKey={(entry) => `${entry.quarter}${entry.time}${entry.score.join()}`}
		dense
		empty={copy.gameLog.noPoints}
	/>
);
