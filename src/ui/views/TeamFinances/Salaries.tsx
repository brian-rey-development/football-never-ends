import type { View } from "@fne/contract";
import { Table, Panel, sortRows, useSort, type SortValue, Text } from "@fne/ui";
import { StackedColumns } from "@fne/ui";
import type { RankedColumn } from "../FreeAgents/MarketTable.tsx";
import { PlayerCell } from "../../components/Cells.tsx";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/links.ts";
import { useLocal } from "../../util/local.ts";
import { salaryChart } from "./salaryChart.ts";
import {
	moneyMillions,
	THOUSANDS_PER_MILLION,
} from "../../components/domain/money.ts";

type Props = Pick<
	View<"teamFinances">,
	"contracts" | "contractTotals" | "salariesSeasons"
>;
type Contract = Props["contracts"][number];
type Row = Contract & { key: number };

const ContractPlayer = ({ p }: { p: Contract }) => (
	<PlayerCell
		pid={p.pid}
		name={fullName(p)}
		sub={[
			p.released
				? fill(copy.teamFinances.salaries.released, { pos: p.pos })
				: p.pos,
		]}
	/>
);

const Room = ({ total, limit }: { total: number; limit: number }) => (
	<>
		{moneyMillions(total)}
		<Text tone="sub">
			{total > limit ? (
				<Text tone="worse">
					{fill(copy.teamFinances.salaries.over, {
						amount: moneyMillions(total - limit),
					})}
				</Text>
			) : (
				fill(copy.teamFinances.salaries.left, {
					amount: moneyMillions(limit - total),
				})
			)}
		</Text>
	</>
);

const SalaryCell = ({
	amount,
	released,
}: {
	amount: number | undefined;
	released: boolean;
}) =>
	amount === undefined ? (
		<Text tone="muted">–</Text>
	) : (
		<Text tone={released ? "muted" : undefined}>{moneyMillions(amount)}</Text>
	);

const useLimit = () => {
	const { salaryCap, salaryCapType, luxuryPayroll } = useLocal([
		"salaryCap",
		"salaryCapType",
		"luxuryPayroll",
	]);
	return {
		value:
			(salaryCapType === "none" ? luxuryPayroll : salaryCap) /
			THOUSANDS_PER_MILLION,
		label:
			salaryCapType === "none"
				? copy.teamFinances.salaries.chart.luxuryLine
				: copy.teamFinances.salaries.chart.cap,
	};
};

const useColumns = (props: Props): RankedColumn<Row>[] => {
	const { value: limit } = useLimit();
	return [
		{
			key: "player",
			...copy.terms.player,
			align: "left",
			cell: (p) => <ContractPlayer p={p} />,
			total: copy.teamFinances.salaries.committed,
			sortable: true,
			sortValue: (p) => p.lastName,
		},
		{
			key: "cap",
			...copy.teamFinances.salaries.capPct,
			cell: (p) => `${p.capPct.toFixed(1)}%`,
			sortable: true,
			sortValue: (p) => p.capPct,
		},
		...props.salariesSeasons.map((season, i): RankedColumn<Row> => ({
			key: String(season),
			label: String(season),
			cell: (p) => <SalaryCell amount={p.amounts[i]} released={p.released} />,
			total: <Room total={props.contractTotals[i] ?? 0} limit={limit} />,
			sortable: true,
			sortValue: (p) => p.amounts[i],
		})),
	];
};

const COMMITMENTS_HEIGHT = 280;

const Commitments = (props: Props) => {
	const limit = useLimit();
	const { columns, series } = salaryChart(
		props.contracts,
		props.salariesSeasons,
	);
	if (columns.length === 0) {
		return null;
	}
	return (
		<Panel title={copy.teamFinances.salaries.chart.title}>
			<StackedColumns
				label={copy.teamFinances.salaries.chart.label}
				columns={columns}
				series={series}
				reference={limit}
				format={moneyMillions}
				yTitle={copy.teamFinances.salaries.chart.yTitle}
				xTitle={copy.teamFinances.salaries.chart.xTitle}
				height={COMMITMENTS_HEIGHT}
			/>
		</Panel>
	);
};

// Every contract the team is paying, season by season, released players included, against the cap
export const Salaries = (props: Props) => {
	const columns = useColumns(props);
	const sort = useSort({ key: String(props.salariesSeasons[0]), dir: "desc" });
	const byKey = new Map(columns.map((col) => [col.key, col.sortValue]));
	const value = (row: Row, key: string): SortValue => byKey.get(key)?.(row);
	// A player cut and re-signed appears twice, so rows are keyed by position in the list
	const rows = props.contracts.map((p, key) => ({ ...p, key }));
	return (
		<>
			<Commitments {...props} />
			<Panel title={copy.terms.salaries.label} flush>
				<Table
					columns={columns}
					rows={sortRows(rows, sort, value)}
					rowKey={(row) => row.key}
					sort={sort}
					empty={copy.teamFinances.salaries.empty}
				/>
			</Panel>
		</>
	);
};
