import { Panel } from "@fne/ui";
import { copy } from "../../../copy.ts";
import { DotPlot, type DotRow } from "@fne/ui";

const T = copy.designDotPlot;

type Item = { name: string; value: number; subject?: boolean };

const WIDE_RECEIVERS: Item[] = [
	{ name: "Malik Turner", value: 32.5 },
	{ name: "Devon Reyes", value: 28 },
	{ name: "Andre Lowell", value: 26.4 },
	{ name: "Chris Okafor", value: 24.8, subject: true },
	{ name: "Sam Whitfield", value: 21.2 },
	{ name: "Jaylen Brooks", value: 19.6 },
	{ name: "Terrell Shaw", value: 17.1 },
	{ name: "Marcus Dunn", value: 14.9 },
	{ name: "Elijah Cruz", value: 12.3 },
	{ name: "Rashad Pope", value: 9.8 },
];

const POSITION_MEDIAN = 20.4;

const TICKET_PRICES: Item[] = [
	{ name: "Atlanta", value: 78, subject: true },
	{ name: "Chicago", value: 92 },
	{ name: "Denver", value: 85 },
	{ name: "Miami", value: 121 },
	{ name: "Seattle", value: 74 },
	{ name: "Tampa Bay", value: 66 },
];

const LEAGUE_TICKET = 88;

const millions = (v: number) => `$${Number(v.toFixed(1))}M`;
const dollars = (v: number) => `$${Math.round(v)}`;

const toRows = (items: Item[]): DotRow[] =>
	items.map((item) => ({
		key: item.name,
		label: item.name,
		value: item.value,
		subject: item.subject,
	}));

export const DotPlotDemo = () => (
	<>
		<Panel title={T.receivers.title} meta={T.receivers.meta} span={7}>
			<DotPlot
				label={T.receivers.label}
				rows={toRows(WIDE_RECEIVERS)}
				format={millions}
				head={{
					label: T.receivers.receiver,
					dot: T.receivers.dot,
					value: copy.terms.salary.label,
				}}
				reference={{
					value: POSITION_MEDIAN,
					label: copy.terms.positionMedian.label,
				}}
			/>
		</Panel>
		<Panel title={T.tickets.title} meta={T.tickets.meta} span={5}>
			<DotPlot
				label={T.tickets.label}
				rows={toRows(TICKET_PRICES)}
				format={dollars}
				includeZero
				sort="asc"
				head={{
					label: copy.terms.team.label,
					dot: T.tickets.dot,
					value: T.tickets.value,
				}}
				reference={{ value: LEAGUE_TICKET, label: T.leagueAverage }}
			/>
		</Panel>
	</>
);
