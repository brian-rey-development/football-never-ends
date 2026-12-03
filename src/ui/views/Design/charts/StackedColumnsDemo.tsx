import { Table, Panel, type Column } from "@fne/ui";
import {
	StackedBar,
	StackedColumns,
	type StackSeries,
	type StackedBarSegment,
} from "@fne/ui";
import { copy, fill } from "../../../copy.ts";
import { money } from "../../../components/domain/money.ts";

const GROUPS = copy.designStackedColumns.groups;
const BY_SEASON = copy.designStackedColumns.bySeason;
const BY_TEAM = copy.designStackedColumns.byTeam;

const CAP = 255000;
const HEIGHT = 300;

const SERIES: StackSeries[] = [
	{ key: "qb", label: GROUPS.qb, tone: "accent" },
	{ key: "ol", label: GROUPS.ol, tone: "ink" },
	{ key: "defense", label: copy.terms.defense.label, tone: "grey" },
	{ key: "other", label: GROUPS.other, tone: "light" },
	{ key: "dead", label: GROUPS.dead, tone: "worse" },
];

const season = (
	year: number,
	[qb, ol, defense, other, dead]: [number, number, number, number, number],
	muted = false,
) => ({
	key: String(year),
	label: String(year),
	muted,
	segments: [
		{ key: "qb", value: qb },
		{ key: "ol", value: ol },
		{ key: "defense", value: defense },
		{ key: "other", value: other },
		{ key: "dead", value: dead },
	],
});

const COLUMNS = [
	season(2027, [42000, 38500, 71200, 84300, 6100]),
	season(2028, [42000, 36200, 63800, 66100, 4800]),
	season(2029, [42000, 29900, 51400, 38700, 2100], true),
	season(2030, [42000, 24300, 38200, 21800, 900], true),
	season(2031, [38000, 12100, 21700, 9400, 0], true),
];

type GroupRow = { team: string; groups: StackedBarSegment[] };

const group = (
	label: string,
	value: number,
	tone: StackedBarSegment["tone"],
): StackedBarSegment => ({ label: `${label} ${money(value)}`, value, tone });

const row = (
	team: string,
	[qb, ol, defense, other, dead]: [number, number, number, number, number],
): GroupRow => ({
	team,
	groups: [
		group(GROUPS.qb, qb, "accent"),
		group(GROUPS.ol, ol, "ink"),
		group(copy.terms.defense.label, defense, "grey"),
		group(GROUPS.other, other, "light"),
		group(GROUPS.dead, dead, "worse"),
	],
});

const TEAMS: GroupRow[] = [
	row("Atlanta", [42000, 38500, 71200, 84300, 6100]),
	row("Buffalo", [51000, 30200, 80400, 83900, 7300]),
	row("Chicago", [18500, 46100, 92800, 98400, 10600]),
	row("Dallas", [55300, 41900, 78200, 96100, 18200]),
	row("Denver", [12100, 33400, 66900, 109500, 0]),
];

const TOTAL = (groups: StackedBarSegment[]) =>
	groups.reduce((sum, g) => sum + g.value, 0);

const BAR_COLUMNS: Column<GroupRow>[] = [
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (r) => r.team,
	},
	{
		key: "bar",
		label: BY_TEAM.bar,
		align: "left",
		cell: (r) => (
			<StackedBar
				segments={r.groups}
				domain={[0, 280000]}
				reference={{
					value: CAP,
					label: fill(BY_TEAM.reference, { value: money(CAP) }),
				}}
				label={fill(BY_TEAM.barLabel, { team: r.team })}
			/>
		),
	},
	{ key: "total", label: BY_TEAM.total, cell: (r) => money(TOTAL(r.groups)) },
];

export const StackedColumnsDemo = () => (
	<>
		<Panel title={BY_SEASON.title} meta={BY_SEASON.meta} span={8}>
			<StackedColumns
				label={BY_SEASON.label}
				columns={COLUMNS}
				series={SERIES}
				reference={{ value: CAP, label: copy.designStackedColumns.salaryCap }}
				format={money}
				yTitle={BY_SEASON.yTitle}
				xTitle={copy.terms.season.label}
				height={HEIGHT}
			/>
		</Panel>
		<Panel title={BY_TEAM.title} meta={BY_TEAM.meta} span={12}>
			<Table columns={BAR_COLUMNS} rows={TEAMS} rowKey={(r) => r.team} dense />
		</Panel>
	</>
);
