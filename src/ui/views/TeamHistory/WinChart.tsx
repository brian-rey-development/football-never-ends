import { Panel, type Span } from "@fne/ui";
import { Lines, type LineX } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { seasonMarkers } from "../LeadersYears/markers.ts";
import { hasPlayed, isTitle, winPct, type SeasonEntry } from "./model.ts";

const HEIGHT = 260;
const MIN_SEASONS = 2;
const EVEN = 0.5;

const xOf = (seasons: readonly SeasonEntry[], showTeam: boolean): LineX[] =>
	seasons.map((h, i) => ({
		key: h.season,
		label: String(h.season),
		sub: showTeam && h.abbrev !== seasons[i - 1]?.abbrev ? h.abbrev : undefined,
		subClass: "ds-label",
	}));

const Tip = ({ h }: { h: SeasonEntry }) => (
	<>
		<b>{h.season}</b>
		{helpers.formatRecord(h)} {helpers.roundWinp(winPct(h))}
		<br />
		{h.roundsWonText}
	</>
);

// Win percentage by season for a franchise or a GM, with .500 as the reference and the title seasons marked
export const WinChart = ({
	history,
	seriesLabel,
	showTeam = false,
	span,
}: {
	history: readonly SeasonEntry[];
	seriesLabel: string;
	showTeam?: boolean;
	span?: Span;
}) => {
	const seasons = history
		.filter(hasPlayed)
		.toSorted((a, b) => a.season - b.season);
	if (seasons.length < MIN_SEASONS) {
		return null;
	}
	return (
		<Panel title={copy.teamHistory.chart.title} span={span}>
			<Lines
				x={xOf(seasons, showTeam)}
				series={[
					{
						key: "winp",
						label: seriesLabel,
						tone: "accent",
						values: seasons.map(winPct),
					},
				]}
				format={helpers.roundWinp}
				height={HEIGHT}
				label={fill(copy.teamHistory.chart.aria, { team: seriesLabel })}
				xTitle={copy.terms.season.label}
				yTitle={copy.teamHistory.chart.winPct}
				references={[
					{ value: EVEN, label: copy.teamHistory.chart.even, tone: "ink" },
				]}
				markers={seasonMarkers(
					seasons.map(isTitle),
					copy.teamHistory.chart.wonTitle,
				)}
				tip={(i) => <Tip h={seasons[i]!} />}
			/>
		</Panel>
	);
};
