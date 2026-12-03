import { useState } from "react";
import { getCols } from "../../util/getCols.ts";
import { Panel, Select } from "@fne/ui";
import { Lines, type LineX } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { colKey } from "../TeamStats/model.ts";
import { statValue, type LeagueStatsView } from "./model.ts";

const HEIGHT = 280;
const MIN_SEASONS = 2;

type StatOption = { stat: string; name: string; label: string };

const optionOf = (stat: string): StatOption => {
	const col = getCols([colKey(stat)])[0]!;
	return {
		stat,
		name: col.desc ?? col.title,
		label: col.desc ? `${col.desc} (${col.title})` : col.title,
	};
};

const statOptions = (view: LeagueStatsView) =>
	view.stats
		.filter((stat) =>
			view.seasons.some((s) => statValue(s, stat) !== undefined),
		)
		.map(optionOf);

// One stat of the family across the league's history, picked from the family's columns
export const StatTrend = ({
	view,
	seriesLabel,
}: {
	view: LeagueStatsView;
	seriesLabel: string;
}) => {
	const [picked, setPicked] = useState<string>();
	const options = statOptions(view);
	const option = options.find((o) => o.stat === picked) ?? options[0];
	const seasons = view.seasons.toSorted((a, b) => a.season - b.season);
	if (!option || seasons.length < MIN_SEASONS) {
		return null;
	}
	const format = (v: number) => helpers.roundStat(v, option.stat);
	const x: LineX[] = seasons.map((s) => ({
		key: s.season,
		label: String(s.season),
	}));
	return (
		<Panel
			title={copy.leagueStats.chart.title}
			actions={
				<Select
					aria-label={copy.leagueStats.chart.statControl}
					value={option.stat}
					onChange={(event) => setPicked(event.currentTarget.value)}
				>
					{options.map((o) => (
						<option key={o.stat} value={o.stat}>
							{o.label}
						</option>
					))}
				</Select>
			}
		>
			<Lines
				x={x}
				series={[
					{
						key: option.stat,
						label: seriesLabel,
						tone: "accent",
						values: seasons.map((s) => statValue(s, option.stat)),
					},
				]}
				format={format}
				height={HEIGHT}
				label={fill(copy.leagueStats.chart.aria, { stat: option.name })}
				xTitle={copy.terms.season.label}
				yTitle={option.name}
				includeZero={false}
				tip={(i) => (
					<>
						<b>{seasons[i]!.season}</b>
						{option.name}{" "}
						{statValue(seasons[i]!, option.stat) === undefined
							? ""
							: format(statValue(seasons[i]!, option.stat)!)}
					</>
				)}
			/>
		</Panel>
	);
};
