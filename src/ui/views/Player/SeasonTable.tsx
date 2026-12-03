import clsx from "clsx";
import { copy, fill } from "../../copy.ts";
import type { ProfileTable, ProfileTableRow } from "@fne/football";
import { Key, KeyItem, TableShell, Tip } from "@fne/ui";

const TOP = 80;
const TOP_DEEP = 90;
const BOTTOM = 20;
const BOTTOM_DEEP = 10;
const STEP_BOTTOM_DEEP = 1;
const STEP_BOTTOM = 2;
const STEP_TOP = 6;
const STEP_TOP_DEEP = 7;

const toneStep = (percentile: number | undefined) => {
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
	return step === undefined ? (
		<>{text}</>
	) : (
		<span className={clsx("st-tone", `st-tone-${step}`)}>{text}</span>
	);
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

const HeadCell = ({
	label,
	tip,
	left,
}: {
	label: string;
	tip?: string;
	left?: boolean;
}) => (
	<th className={left ? "ds-left" : undefined}>
		{tip ? <Tip tip={tip}>{label}</Tip> : label}
	</th>
);

const SeasonRow = ({
	row,
	subject,
}: {
	row: ProfileTableRow;
	subject: boolean;
}) => (
	<tr className={clsx(subject && "ds-subject")}>
		<td className="ds-left">{row.season}</td>
		<td className="ds-left">{row.team}</td>
		{row.cells.map((text, i) => (
			<td key={i}>
				<Cell text={text} percentile={row.percentiles?.[i]} />
			</td>
		))}
	</tr>
);

const SummaryRow = ({
	label,
	note,
	cells,
	className,
}: {
	label: string;
	note?: string;
	cells: string[];
	className: string;
}) => (
	<tr className={className}>
		<td className="ds-left">{label}</td>
		<td className="ds-left">{note}</td>
		{cells.map((text, i) => (
			<td key={i}>{text}</td>
		))}
	</tr>
);

const hasTones = (table: ProfileTable) =>
	table.rows.some((row) =>
		row.percentiles?.some((p) => toneStep(p) !== undefined),
	);

export const SeasonTable = ({ table }: { table: ProfileTable }) => (
	<>
		{hasTones(table) ? <SeasonKey /> : null}
		<TableShell className="st-table">
			<thead>
				<tr>
					<HeadCell label={copy.terms.season.label} left />
					<HeadCell label={copy.terms.team.label} left />
					{table.columns.map((column) => (
						<HeadCell
							key={column.label}
							label={column.label}
							tip={column.title}
						/>
					))}
				</tr>
			</thead>
			<tbody>
				{table.rows.map((row) => (
					<SeasonRow
						key={row.season}
						row={row}
						subject={table.rows.length > 1 && row.current}
					/>
				))}
			</tbody>
			{table.total || table.league ? (
				<tfoot>
					{table.total ? (
						<SummaryRow
							className="st-career"
							label={copy.terms.career.label}
							cells={table.total}
						/>
					) : null}
					{table.league ? (
						<SummaryRow
							className="st-league"
							label={copy.player.performance.leagueRow}
							note={fill(copy.player.performance.leagueRowNote, {
								season: table.league.season,
							})}
							cells={table.league.cells}
						/>
					) : null}
				</tfoot>
			) : null}
		</TableShell>
	</>
);
