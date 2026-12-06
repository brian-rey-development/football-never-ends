import { Table, VisuallyHidden, type Column } from "@fne/ui";
import { copy } from "../../copy.ts";
import { periodLabel } from "../LiveGame/format.ts";
import type { SavedGame } from "./model.ts";

const SIDES = [1, 0] as const;
const NO_POINTS = "–";

type Side = (typeof SIDES)[number];

const periodsOf = (game: SavedGame) =>
	Math.max(game.numPeriods, ...game.teams.map((t) => t.ptsQtrs?.length ?? 0));

const columnsOf = (game: SavedGame): Column<Side>[] => [
	{
		key: "team",
		label: <VisuallyHidden>{copy.terms.team.label}</VisuallyHidden>,
		align: "left",
		fill: true,
		cell: (side) => game.teams[side].abbrev,
	},
	...Array.from({ length: periodsOf(game) }, (_, i) => ({
		key: String(i),
		label: periodLabel(i + 1, game.numPeriods),
		cell: (side: Side) => game.teams[side].ptsQtrs?.[i] ?? NO_POINTS,
	})),
];

// Points by quarter, small enough to sit between the two final scores so the page has one scoreboard and no second line score
export const QuarterLines = ({ game }: { game: SavedGame }) => (
	<Table columns={columnsOf(game)} rows={[...SIDES]} rowKey={String} dense />
);
