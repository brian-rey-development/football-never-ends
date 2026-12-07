import { EmptyState, Lines, Panel } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { EMPTY } from "../../components/domain/empty.ts";
import { seasonMarkers } from "./markers.ts";
import { leaderName, type YearsView } from "./model.ts";
import { statName } from "./shared.tsx";

const HEIGHT = 260;
const MIN_SEASONS = 2;

// The leading value of one stat season by season, with the seasons the leader played for the user's team marked
export const LeaderTrend = ({ view }: { view: YearsView }) => {
	const rows = view.allLeaders
		.filter((row) => row.leaders[0])
		.toSorted((a, b) => a.season - b.season);
	if (rows.length < MIN_SEASONS) {
		return (
			<Panel title={copy.leadersYears.chart.title}>
				<EmptyState>{EMPTY.seasonsYet}</EmptyState>
			</Panel>
		);
	}
	const name = statName(view.stat);
	const value = (i: number) => rows[i]!.leaders[0]!;
	return (
		<Panel title={copy.leadersYears.chart.title} sub={name}>
			<Lines
				x={rows.map((row) => ({
					key: row.season,
					label: String(row.season),
				}))}
				series={[
					{
						key: view.stat,
						label: copy.leadersYears.chart.leader,
						tone: "accent",
						values: rows.map((row) => row.leaders[0]!.stat),
					},
				]}
				format={(v) => helpers.roundStat(v, view.stat)}
				height={HEIGHT}
				label={fill(copy.leadersYears.chart.aria, { stat: name })}
				xTitle={copy.terms.season.label}
				yTitle={name}
				markers={seasonMarkers(
					rows.map((row) => !!row.leaders[0]?.userTeam),
					copy.leadersYears.chart.yourTeam,
				)}
				tip={(i) => (
					<>
						<b>{rows[i]!.season}</b>
						{leaderName(value(i))}{" "}
						{helpers.roundStat(value(i).stat, view.stat, true)}
						{value(i).userTeam ? (
							<>
								<br />
								{copy.leadersYears.chart.yourTeam}
							</>
						) : null}
					</>
				)}
			/>
		</Panel>
	);
};
