import { getCols } from "../../util/getCols.ts";
import { EmptyState, Lines, Panel, Select, type LineX } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { EMPTY } from "../../components/domain/empty.ts";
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

export const statOptions = (view: LeagueStatsView) =>
	view.stats
		.filter((stat) =>
			view.seasons.some((s) => statValue(s, stat) !== undefined),
		)
		.map(optionOf);

// The stat a view shows, falling back to the family's first when the remembered one is not in it
export const optionFor = (
	options: readonly StatOption[],
	picked: string | undefined,
) => options.find((o) => o.stat === picked) ?? options[0];

export const StatPicker = ({
	options,
	value,
	onChange,
}: {
	options: readonly StatOption[];
	value: string;
	onChange: (stat: string) => void;
}) => (
	<Select
		aria-label={copy.leagueStats.chart.statControl}
		value={value}
		onChange={(event) => onChange(event.currentTarget.value)}
	>
		{options.map((o) => (
			<option key={o.stat} value={o.stat}>
				{o.label}
			</option>
		))}
	</Select>
);

// One stat of the family across the league's history, for the average team or one franchise
export const StatTrend = ({
	view,
	option,
	seriesLabel,
}: {
	view: LeagueStatsView;
	option: StatOption | undefined;
	seriesLabel: string;
}) => {
	const seasons = view.seasons.toSorted((a, b) => a.season - b.season);
	if (!option || seasons.length < MIN_SEASONS) {
		return (
			<Panel title={copy.leagueStats.chart.title}>
				<EmptyState>{EMPTY.seasonsYet}</EmptyState>
			</Panel>
		);
	}
	const format = (v: number) => helpers.roundStat(v, option.stat);
	const x: LineX[] = seasons.map((s) => ({
		key: s.season,
		label: String(s.season),
	}));
	const valueAt = (i: number) => statValue(seasons[i]!, option.stat);
	return (
		<Panel title={copy.leagueStats.chart.title} sub={option.name}>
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
						{option.name} {valueAt(i) === undefined ? "" : format(valueAt(i)!)}
					</>
				)}
			/>
		</Panel>
	);
};
