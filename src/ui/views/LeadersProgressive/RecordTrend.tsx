import type { View } from "@fne/contract";
import { Panel } from "@fne/ui";
import { Lines } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { statName } from "../LeadersYears/shared.tsx";

type ProgressiveView = View<"leadersProgressive">;
type Row = ProgressiveView["allLeaders"][number];
type Mark = Row["singleSeason"];

const HEIGHT = 260;
const MIN_SEASONS = 2;

const nameOf = (mark: Mark) =>
	mark ? `${mark.firstName} ${mark.lastName}` : "";

// The best single season so far against each season's leader, so a record shows as a step
export const RecordTrend = ({ view }: { view: ProgressiveView }) => {
	const rows = view.allLeaders.toSorted((a, b) => a.season - b.season);
	if (rows.length < MIN_SEASONS) {
		return null;
	}
	const name = statName(view.stat);
	const text = (mark: Mark) =>
		mark
			? `${nameOf(mark)} ${helpers.roundStat(mark.stat, view.stat, true)}`
			: "";
	return (
		<Panel title={copy.leadersProgressive.chart.title}>
			<Lines
				x={rows.map((row) => ({
					key: row.season,
					label: String(row.season),
				}))}
				series={[
					{
						key: "record",
						label: copy.leadersProgressive.kinds.singleSeason.label,
						tone: "accent",
						values: rows.map((row) => row.singleSeason?.stat),
					},
					{
						key: "leader",
						label: copy.leadersProgressive.kinds.yearByYear.label,
						tone: "muted",
						values: rows.map((row) => row.yearByYear?.stat),
					},
				]}
				format={(v) => helpers.roundStat(v, view.stat)}
				height={HEIGHT}
				label={fill(copy.leadersProgressive.chart.aria, { stat: name })}
				xTitle={copy.terms.season.label}
				yTitle={name}
				tip={(i) => (
					<>
						<b>{rows[i]!.season}</b>
						{copy.leadersProgressive.kinds.singleSeason.label}{" "}
						{text(rows[i]!.singleSeason)}
						<br />
						{copy.leadersProgressive.kinds.yearByYear.label}{" "}
						{text(rows[i]!.yearByYear)}
					</>
				)}
			/>
		</Panel>
	);
};
