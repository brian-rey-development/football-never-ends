import type { FootballProfile, LedgerKind, LedgerRow } from "@fne/football";
import {
	Table,
	EmptyState,
	Panel,
	Text,
	Tip,
	type Column,
	type Span,
} from "@fne/ui";
import { StackedColumns, type StackSeries, type StackedColumn } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { useLocal } from "../../util/local.ts";
import { money } from "../../components/domain/money.ts";

const L = copy.player.contract.ledger;
const HEIGHT = 220;
const PERCENT = 100;
const KINDS: readonly LedgerKind[] = ["paid", "guaranteed", "open", "dead"];

// Ink rather than the team accent for guaranteed money, since an orange or red team color would read as dead money
const SERIES: readonly StackSeries[] = [
	{ key: "paid", label: L.kinds.paid, tone: "grey" },
	{ key: "guaranteed", label: L.kinds.guaranteed, tone: "ink" },
	{ key: "open", label: L.kinds.open, tone: "light" },
	{ key: "dead", label: L.kinds.dead, tone: "worse" },
];

const sumOf = (rows: readonly LedgerRow[], kind: LedgerKind) =>
	rows
		.filter((row) => row.kind === kind)
		.reduce((total, row) => total + row.amount, 0);

// One column per season, a season paid by two teams (a new deal beside dead money from the old one) stacking both
const columnsOf = (ledger: readonly LedgerRow[]): StackedColumn[] =>
	[...new Set(ledger.map((row) => row.season))].map((season) => {
		const rows = ledger.filter((row) => row.season === season);
		return {
			key: String(season),
			label: String(season),
			segments: KINDS.map((kind) => ({ key: kind, value: sumOf(rows, kind) })),
		};
	});

const TeamCell = ({ tid }: { tid: number }) => {
	const { teamInfoCache } = useLocal(["teamInfoCache"]);
	return <>{teamInfoCache[tid]?.abbrev ?? ""}</>;
};

const tableColumns = (salaryCap: number): Column<LedgerRow>[] => [
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		cell: (row) => row.season,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (row) => <TeamCell tid={row.tid} />,
	},
	{
		key: "amount",
		label: copy.terms.salary.label,
		cell: (row) => money(row.amount),
	},
	{
		key: "share",
		label: L.columns.capShare,
		tip: L.columns.capShareTip,
		cell: (row) => `${((row.amount / salaryCap) * PERCENT).toFixed(1)}%`,
	},
	{
		key: "status",
		label: L.columns.status,
		align: "left",
		fill: true,
		wrap: true,
		cell: (row) => (
			<Tip tip={L.kindTips[row.kind]}>
				<Text tone={row.kind === "dead" ? "worse" : undefined}>
					{L.kinds[row.kind]}
				</Text>
			</Tip>
		),
	},
];

// Every season of every deal the player signed: what was paid, what is locked in, what a release would still free and what a past release left behind
export const ContractLedger = ({
	profile,
	name,
	span,
}: {
	profile: FootballProfile;
	name: string;
	span?: Span;
}) => {
	const { ledger, salaryCap } = profile.contract;
	if (ledger.length === 0) {
		return (
			<Panel title={L.title} span={span}>
				<EmptyState>{L.empty}</EmptyState>
			</Panel>
		);
	}
	return (
		<Panel title={L.title} span={span}>
			<StackedColumns
				columns={columnsOf(ledger)}
				series={SERIES}
				format={money}
				yTitle={copy.terms.salary.label}
				xTitle={copy.terms.season.label}
				height={HEIGHT}
				label={fill(L.chartLabel, { name })}
			/>
			<Table
				columns={tableColumns(salaryCap)}
				rows={ledger}
				rowKey={(row) => `${row.season}-${row.tid}-${row.kind}`}
				dense
			/>
		</Panel>
	);
};
