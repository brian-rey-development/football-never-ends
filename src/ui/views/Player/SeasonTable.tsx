import { copy, fill } from "../../copy.ts";
import type { ProfileTable, ProfileTableRow } from "@fne/football";
import { Key, KeyItem, Table, Tint, type Column, type TintStep } from "@fne/ui";

const TOP = 80;
const TOP_DEEP = 90;
const BOTTOM = 20;
const BOTTOM_DEEP = 10;
const STEP_BOTTOM_DEEP = 1;
const STEP_BOTTOM = 2;
const STEP_TOP = 6;
const STEP_TOP_DEEP = 7;

const toneStep = (percentile: number | undefined): TintStep | undefined => {
	if (percentile === undefined) {
		return undefined;
	}
	if (percentile >= TOP_DEEP) {
		return STEP_TOP_DEEP;
	}
	if (percentile >= TOP) {
		return STEP_TOP;
	}
	if (percentile <= BOTTOM_DEEP) {
		return STEP_BOTTOM_DEEP;
	}
	return percentile <= BOTTOM ? STEP_BOTTOM : undefined;
};

const stepVar = (step: number) => `var(--pctl-${step})`;

const Cell = ({ text, percentile }: { text: string; percentile?: number }) => {
	const step = toneStep(percentile);
	return step === undefined ? <>{text}</> : <Tint step={step}>{text}</Tint>;
};

const SeasonKey = () => (
	<Key>
		<KeyItem kind="square" color={stepVar(STEP_TOP_DEEP)}>
			{copy.player.performance.advancedKeyTop}
		</KeyItem>
		<KeyItem kind="square" color={stepVar(STEP_BOTTOM_DEEP)}>
			{copy.player.performance.advancedKeyBottom}
		</KeyItem>
	</Key>
);

const hasTones = (table: ProfileTable) =>
	table.rows.some((row) =>
		row.percentiles?.some((p) => toneStep(p) !== undefined),
	);

const leadColumns = (table: ProfileTable): Column<ProfileTableRow>[] => [
	{
		key: "season",
		label: copy.terms.season.label,
		align: "left",
		cell: (row) => row.season,
		total: table.total ? copy.terms.career.label : undefined,
		note: table.league ? copy.player.performance.leagueRow : undefined,
	},
	{
		key: "team",
		label: copy.terms.team.label,
		align: "left",
		cell: (row) => row.team,
		note: table.league
			? fill(copy.player.performance.leagueRowNote, {
					season: table.league.season,
				})
			: undefined,
	},
];

const statColumns = (table: ProfileTable): Column<ProfileTableRow>[] =>
	table.columns.map((column, i) => ({
		key: `stat-${i}`,
		label: column.label,
		tip: column.title,
		cell: (row) => (
			<Cell text={row.cells[i] ?? ""} percentile={row.percentiles?.[i]} />
		),
		total: table.total?.[i],
		note: table.league?.cells[i],
	}));

export const SeasonTable = ({ table }: { table: ProfileTable }) => (
	<>
		{hasTones(table) ? <SeasonKey /> : null}
		<Table
			columns={[...leadColumns(table), ...statColumns(table)]}
			rows={table.rows}
			rowKey={(row) => row.season}
			isSubject={(row) => table.rows.length > 1 && row.current}
		/>
	</>
);
