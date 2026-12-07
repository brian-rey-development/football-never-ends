import type {
	FootballAnalytics,
	LeagueRow,
	LeagueTabData,
} from "@fne/football";
import { Panel, type Column } from "@fne/ui";
import { withLeagueAverage } from "../../components/leagueTable/averages.ts";
import { useLeagueTable } from "../../components/leagueTable/useLeagueTable.tsx";
import { fmt, metricTip, teamUrl } from "./format.ts";
import {
	metricOf,
	netOf,
	readAxis,
	type Mode,
	type Side,
} from "./leagueModel.ts";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics.league;
const NET = "net";

type Figure = Column<LeagueRow> & { show: (v: number) => string };

const metricColumn = (
	league: LeagueTabData,
	side: Side,
	key: string,
): Figure => {
	const metric = metricOf(league, key);
	const read = readAxis({ side, key });
	const show = (v: number) => fmt(v, metric.format, metric.key);
	return {
		key: `${side}-${key}`,
		label:
			side === "offense"
				? metric.short
				: fill(TEXT.allowedSuffix, { label: metric.short }),
		name:
			side === "offense"
				? metric.label
				: fill(TEXT.allowedSuffix, { label: metric.label }),
		tip: metricTip(key) ?? metric.label,
		ascendingFirst:
			side === "offense" ? metric.lowerIsBetter : !metric.lowerIsBetter,
		sortValue: read,
		cell: (row) => show(read(row)),
		show,
	};
};

const netColumn = (mode: Mode): Figure => {
	const net = netOf(mode.netKey);
	return {
		key: NET,
		label: mode.net.label,
		tip: mode.net.tip,
		sortValue: net,
		cell: (row) => mode.netFormat(net(row)),
		show: mode.netFormat,
	};
};

const figures = (league: LeagueTabData, mode: Mode) => [
	netColumn(mode),
	...mode.columns.map(([side, key]) => metricColumn(league, side, key)),
];

const columns = (
	data: FootballAnalytics,
	league: LeagueTabData,
	mode: Mode,
): Column<LeagueRow>[] => {
	const shown = figures(league, mode);
	const team: Column<LeagueRow> = {
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		fill: true,
		ascendingFirst: true,
		sortValue: (row) => row.team.region,
		cell: (row) => (
			<a href={teamUrl("team", row.team, data.season)}>{row.team.region}</a>
		),
	};
	return withLeagueAverage(
		[team, ...shown],
		league.rows,
		(col, mean) => shown.find((f) => f.key === col.key)?.show(mean) ?? "",
	);
};

// Every team on the measures of the charts, ranked by the net figure, with the league average under each column
export const LeagueTable = ({
	data,
	league,
	mode,
}: {
	data: FootballAnalytics;
	league: LeagueTabData;
	mode: Mode;
}) => {
	const table = useLeagueTable({
		name: "analytics-league",
		columns: columns(data, league, mode),
		rows: league.rows,
		rowKey: (row) => row.team.tid,
		isSubject: (row) => row.team.tid === data.team.tid,
		initialSort: { key: NET, dir: "desc" },
		rank: true,
	});
	return (
		<Panel
			title={copy.terms.teams.label}
			sub={fill(TEXT.count, { count: league.rows.length })}
			flush
		>
			{table.body}
		</Panel>
	);
};
