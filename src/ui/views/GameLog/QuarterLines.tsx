import { copy } from "../../copy.ts";
import { periodLabel } from "../LiveGame/format.ts";
import type { SavedGame } from "./model.ts";

const SIDES = [1, 0] as const;

// Points by quarter, small enough to sit between the two final scores so the page has one scoreboard and no second line score
export const QuarterLines = ({ game }: { game: SavedGame }) => {
	const periods = Math.max(
		game.numPeriods,
		...game.teams.map((t) => t.ptsQtrs?.length ?? 0),
	);
	const labels = Array.from({ length: periods }, (_, i) =>
		periodLabel(i + 1, game.numPeriods),
	);
	return (
		<table className="mc-quarters" aria-label={copy.gameLog.quarters}>
			<thead>
				<tr>
					<td />
					{labels.map((label) => (
						<th key={label} scope="col">
							{label}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{SIDES.map((tn) => (
					<tr key={tn}>
						<th scope="row">{game.teams[tn].abbrev}</th>
						{labels.map((label, i) => (
							<td key={label}>{game.teams[tn].ptsQtrs?.[i] ?? "–"}</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	);
};
