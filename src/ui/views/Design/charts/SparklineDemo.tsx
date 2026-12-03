import { signed, meanOr } from "@fne/kernel";
import { copy, fill } from "../../../copy.ts";
import { Table, Key, KeyItem, Panel, type Column } from "@fne/ui";
import { FormStrip, MarginStrip, Sparkline, type FormResult } from "@fne/ui";

const FORM_TEXT = copy.designSparkline.form;
const STANDINGS_TEXT = copy.designSparkline.standings;

type QbRow = {
	pid: number;
	name: string;
	team: string;
	epa: readonly number[];
	subject?: boolean;
};

const LEAGUE_EPA = 0.04;
const EPA_DOMAIN = [-0.35, 0.45] as const;
const EPA_DIGITS = 2;

const QBS: QbRow[] = [
	{
		pid: 1,
		name: "M. Hale",
		team: "ATL",
		subject: true,
		epa: [0.02, 0.11, -0.08, 0.14, 0.21, 0.18, 0.09, 0.27],
	},
	{
		pid: 2,
		name: "T. Brandt",
		team: "BOS",
		epa: [0.31, 0.22, 0.28, 0.1, 0.05, 0.12, 0.19, 0.08],
	},
	{
		pid: 3,
		name: "D. Okoye",
		team: "DEN",
		epa: [-0.12, -0.2, -0.05, 0.03, -0.1, 0.0, 0.06, 0.02],
	},
	{
		pid: 4,
		name: "R. Castillo",
		team: "MIA",
		epa: [0.08, 0.04, 0.09, 0.07, 0.05, 0.1, 0.06, 0.08],
	},
	{
		pid: 5,
		name: "J. Vance",
		team: "CHI",
		epa: [-0.25, -0.18, -0.3, -0.09, -0.15, -0.22, -0.04, -0.11],
	},
	{
		pid: 6,
		name: "K. Lindqvist",
		team: "SEA",
		epa: [0.15, 0.02, 0.2, -0.14, 0.33, -0.06, 0.25, 0.12],
	},
];

const QB_COLUMNS: Column<QbRow>[] = [
	{
		key: "name",
		label: FORM_TEXT.quarterback,
		align: "left",
		cell: (r) => r.name,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (r) => r.team,
	},
	{
		key: "trend",
		label: FORM_TEXT.trend,
		align: "left",
		cell: (r) => (
			<Sparkline
				values={r.epa}
				reference={LEAGUE_EPA}
				domain={EPA_DOMAIN}
				subject={r.subject}
				label={fill(FORM_TEXT.trendLabel, {
					name: r.name,
					values: r.epa.map((v) => signed(v, EPA_DIGITS)).join(", "),
				})}
			/>
		),
	},
	{
		key: "last",
		label: FORM_TEXT.lastWeek,
		cell: (r) => signed(r.epa.at(-1)!, EPA_DIGITS),
	},
	{
		key: "avg",
		label: copy.terms.season.label,
		cell: (r) => signed(meanOr(r.epa, 0), EPA_DIGITS),
	},
];

const QbTrends = () => (
	<Panel title={FORM_TEXT.title} meta={FORM_TEXT.meta} span={12} flush>
		<Table
			columns={QB_COLUMNS}
			rows={QBS}
			rowKey={(r) => r.pid}
			isSubject={(r) => r.subject === true}
		/>
		<Key>
			<KeyItem kind="line">{FORM_TEXT.key}</KeyItem>
			<KeyItem kind="dashed">{copy.designSparkline.leagueAverage}</KeyItem>
		</Key>
	</Panel>
);

type FormRow = {
	id: number;
	team: string;
	record: string;
	margins: readonly number[];
	subject?: boolean;
};

const MAX_MARGIN = 28;

const FORM: FormRow[] = [
	{
		id: 1,
		team: "Atlanta",
		record: "7-3",
		subject: true,
		margins: [-3, 10, 14, -7, 3, 17, 6, -10, 21, 7],
	},
	{
		id: 2,
		team: "Boston",
		record: "8-2",
		margins: [7, 3, 24, 10, -3, 14, 6, 17, 3, 10],
	},
	{
		id: 3,
		team: "Denver",
		record: "5-4-1",
		margins: [-14, 3, 0, -6, 9, -3, 7, 0, -10, 13],
	},
	{
		id: 4,
		team: "Miami",
		record: "4-6",
		margins: [-7, -3, 6, -17, -10, 3, -21, 8, -4, -6],
	},
	{
		id: 5,
		team: "Chicago",
		record: "2-8",
		margins: [-20, -13, -3, -24, 3, -17, -9, -6, -28, -10],
	},
];

const resultOf = (margin: number): FormResult =>
	margin > 0 ? "W" : margin < 0 ? "L" : "T";

const resultsText = (margins: readonly number[]) =>
	margins.map((m) => resultOf(m)).join(" ");

const FORM_COLUMNS: Column<FormRow>[] = [
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (r) => r.team,
	},
	{ key: "record", label: copy.terms.record.label, cell: (r) => r.record },
	{
		key: "form",
		label: STANDINGS_TEXT.lastTen,
		align: "left",
		cell: (r) => (
			<FormStrip
				results={r.margins.map(resultOf)}
				label={fill(STANDINGS_TEXT.lastTenLabel, {
					team: r.team,
					results: resultsText(r.margins),
				})}
			/>
		),
	},
	{
		key: "margin",
		label: STANDINGS_TEXT.byMargin,
		align: "left",
		cell: (r) => (
			<MarginStrip
				margins={r.margins}
				max={MAX_MARGIN}
				label={fill(STANDINGS_TEXT.marginLabel, {
					team: r.team,
					margins: r.margins.map((m) => signed(m, 0)).join(", "),
				})}
			/>
		),
	},
];

const Standings = () => (
	<Panel
		title={STANDINGS_TEXT.title}
		meta={STANDINGS_TEXT.meta}
		span={12}
		flush
	>
		<Table
			columns={FORM_COLUMNS}
			rows={FORM}
			rowKey={(r) => r.id}
			isSubject={(r) => r.subject === true}
		/>
		<Key>
			<KeyItem kind="square">{STANDINGS_TEXT.resultsKey}</KeyItem>
			<KeyItem kind="tick">
				{fill(STANDINGS_TEXT.marginKey, { max: MAX_MARGIN })}
			</KeyItem>
		</Key>
	</Panel>
);

export const SparklineDemo = () => (
	<>
		<QbTrends />
		<Standings />
	</>
);
