import type { DraftedPlayer } from "@fne/football";
import { countText } from "../../../common/countText.ts";
import { Key, KeyItem, Panel } from "@fne/ui";
import { Columns, type ColumnDatum } from "@fne/ui";
import { copy } from "../../copy.ts";

const HEIGHT = 240;
const MIN_CLASSES = 2;

const classesOf = (players: readonly DraftedPlayer[]): ColumnDatum[] => {
	const byYear = Map.groupBy(players, (p) => p.draftYear);
	return [...byYear.entries()]
		.toSorted(([a], [b]) => a - b)
		.map(([year, picks]) => {
			const value = Math.sumPrecise(picks.map((p) => p.av));
			return {
				id: year,
				label: String(year),
				value,
				tip: (
					<>
						<b>{year}</b>
						{copy.draftTeamHistory.chart.yLabel} {value}
						<br />
						{countText(picks.length, "pick")}
					</>
				),
			};
		});
};

// Career approximate value of everything a team drafted, class by class
export const ClassChart = ({
	players,
}: {
	players: readonly DraftedPlayer[];
}) => {
	const columns = classesOf(players);
	if (columns.length < MIN_CLASSES) {
		return null;
	}
	return (
		<Panel
			title={copy.draftTeamHistory.chart.title}
			actions={
				<Key>
					<KeyItem kind="square" color="var(--accent)">
						{copy.draftTeamHistory.chart.key}
					</KeyItem>
				</Key>
			}
		>
			<Columns
				columns={columns}
				yLabel={copy.draftTeamHistory.chart.yLabel}
				axisLabel={copy.draftTeamHistory.chart.axis}
				format={String}
				height={HEIGHT}
				label={copy.draftTeamHistory.chart.aria}
			/>
		</Panel>
	);
};
