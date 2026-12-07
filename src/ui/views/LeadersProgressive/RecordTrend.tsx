import { EmptyState, Lines, Panel } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { EMPTY } from "../../components/domain/empty.ts";
import { statName } from "../LeadersYears/shared.tsx";
import { markText, type ProgressiveView } from "./model.ts";

const HEIGHT = 260;
const MIN_SEASONS = 2;

// The best career total ever and the best among active players, season by season, so a record shows as a step and the chase as the gap between the lines
export const RecordTrend = ({ view }: { view: ProgressiveView }) => {
	const rows = view.allLeaders.toSorted((a, b) => a.season - b.season);
	const kinds = copy.leadersProgressive.kinds;
	if (rows.length < MIN_SEASONS) {
		return (
			<Panel title={copy.leadersProgressive.chart.title}>
				<EmptyState>{EMPTY.seasonsYet}</EmptyState>
			</Panel>
		);
	}
	const name = statName(view.stat);
	return (
		<Panel title={copy.leadersProgressive.chart.title} sub={name}>
			<Lines
				x={rows.map((row) => ({
					key: row.season,
					label: String(row.season),
				}))}
				series={[
					{
						key: "career",
						label: kinds.career.label,
						tone: "accent",
						values: rows.map((row) => row.career?.stat),
					},
					{
						key: "active",
						label: kinds.active.label,
						tone: "muted",
						values: rows.map((row) => row.active?.stat),
					},
				]}
				format={(v) => helpers.roundStat(v, view.stat)}
				height={HEIGHT}
				label={fill(copy.leadersProgressive.chart.aria, { stat: name })}
				xTitle={copy.terms.season.label}
				yTitle={name}
				includeZero={false}
				tip={(i) => (
					<>
						<b>{rows[i]!.season}</b>
						{kinds.career.label} {markText(rows[i]!.career, view.stat)}
						<br />
						{kinds.active.label} {markText(rows[i]!.active, view.stat)}
					</>
				)}
			/>
		</Panel>
	);
};
