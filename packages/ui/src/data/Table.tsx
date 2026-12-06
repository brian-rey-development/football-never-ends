import { VisuallyHidden } from "../text/VisuallyHidden.tsx";
import { uiStrings } from "../host.ts";
import type { Align, Column, RowGroup, Sort, SortDir } from "./tableTypes.ts";
import clsx from "clsx";
import { Fragment, type KeyboardEvent, type ReactNode } from "react";
import { EmptyState } from "../text/Feedback.tsx";
import { Icon } from "../text/Icon.tsx";
import { MessageCell } from "./MessageCell.tsx";
import { SortableBody, type Reorder } from "./Sortable.tsx";
import { Tip } from "../text/Tip.tsx";

const ALIGN_CLASS: Record<Align, string | undefined> = {
	left: "ds-left",
	right: undefined,
	center: "ds-center",
};

// The table shell every data table shares: scroll wrapper, sticky first column, right-aligned figures by default
export const TableShell = ({
	dense,
	scroll,
	className,
	children,
}: {
	dense?: boolean;
	// Holds a long list to the viewport's height with the header pinned, so the blocks above it stay in sight while it scrolls
	scroll?: boolean;
	className?: string;
	children: ReactNode;
}) => (
	<div className={clsx("ds-table-wrap", scroll && "ds-table-scroll")}>
		<table className={clsx("ds-table", dense && "ds-table-dense", className)}>
			{children}
		</table>
	</div>
);

const ARIA_SORT: Record<SortDir, "ascending" | "descending"> = {
	asc: "ascending",
	desc: "descending",
};

const SortButton = ({
	label,
	column,
	sort,
}: {
	label: ReactNode;
	column: string;
	sort: Sort;
}) => (
	<button type="button" className="ds-sort" onClick={() => sort.onSort(column)}>
		{label}
		{sort.key === column ? (
			<Icon name={sort.dir === "asc" ? "arrowUp" : "arrowDown"} />
		) : null}
	</button>
);

const HeadCell = <Row,>({ col, sort }: { col: Column<Row>; sort?: Sort }) => {
	const label = col.tip ? <Tip tip={col.tip}>{col.label}</Tip> : col.label;
	const sortable = (col.sortable || col.sortValue) && sort;
	return (
		<th
			className={clsx(
				ALIGN_CLASS[col.align ?? "right"],
				col.fill && "ds-col-fill",
				col.slot && "ds-slot",
			)}
			aria-sort={sort?.key === col.key ? ARIA_SORT[sort.dir] : undefined}
		>
			{sortable ? (
				<SortButton label={label} column={col.key} sort={sort} />
			) : (
				label
			)}
		</th>
	);
};

const hasTotals = <Row,>(columns: Column<Row>[]) =>
	columns.some((col) => col.total !== undefined);

const hasNotes = <Row,>(columns: Column<Row>[]) =>
	columns.some((col) => col.note !== undefined);

type BodyProps<Row> = {
	columns: Column<Row>[];
	rows: Row[];
	rowKey: (row: Row) => string | number;
	isSubject?: (row: Row) => boolean;
	groupOf?: (row: Row) => RowGroup;
	selection?: Selection<Row>;
	sort?: Sort;
	// A row that is one message across every column after its first, such as an event between games. Return undefined for an ordinary row
	fullWidth?: (row: Row) => ReactNode | undefined;
};

type Selection<Row> = {
	isSelected: (row: Row) => boolean;
	onSelect: (row: Row) => void;
	canSelect?: (row: Row) => boolean;
};

// Rows that cannot be picked, such as a game already played, stay plain instead of looking clickable
const activeSelection = <Row,>(
	row: Row,
	selection: Selection<Row> | undefined,
) =>
	selection && (selection.canSelect?.(row) ?? true) ? selection : undefined;

const SELECT_KEYS = new Set(["Enter", " "]);

const rowProps = <Row,>(row: Row, selection: Selection<Row> | undefined) =>
	selection
		? {
				tabIndex: 0,
				"aria-selected": selection.isSelected(row),
				onClick: () => selection.onSelect(row),
				onKeyDown: (e: KeyboardEvent<HTMLTableRowElement>) => {
					if (e.target === e.currentTarget && SELECT_KEYS.has(e.key)) {
						e.preventDefault();
						selection.onSelect(row);
					}
				},
			}
		: {};

const BodyCell = <Row,>({
	col,
	row,
	sorted,
}: {
	col: Column<Row>;
	row: Row;
	sorted: boolean;
}) => (
	<td
		className={clsx(
			ALIGN_CLASS[col.align ?? "right"],
			sorted && "ds-sorted",
			col.wrap && "ds-wrap",
			col.slot && "ds-slot",
		)}
	>
		{col.cell(row)}
	</td>
);

const rowClasses = <Row,>(
	row: Row,
	active: Selection<Row> | undefined,
	isSubject: ((row: Row) => boolean) | undefined,
) =>
	clsx(
		isSubject?.(row) && "ds-subject",
		active && "ds-selectable",
		active?.isSelected(row) && "ds-selected",
	);

type RowProps<Row> = Omit<BodyProps<Row>, "rows" | "rowKey" | "groupOf"> & {
	row: Row;
};

type CellsProps<Row> = {
	columns: Column<Row>[];
	row: Row;
	sort: Sort | undefined;
	message: ReactNode | undefined;
};

const RowCells = <Row,>({ columns, row, sort, message }: CellsProps<Row>) => {
	const shown = message === undefined ? columns : columns.slice(0, 1);
	return (
		<>
			{shown.map((col) => (
				<BodyCell
					key={col.key}
					col={col}
					row={row}
					sorted={sort?.key === col.key}
				/>
			))}
			{message === undefined ? null : (
				<MessageCell span={columns.length - 1}>{message}</MessageCell>
			)}
		</>
	);
};

const BodyRow = <Row,>(props: RowProps<Row>) => {
	const { row, columns, isSubject, selection, sort, fullWidth } = props;
	const active = activeSelection(row, selection);
	return (
		<tr
			className={rowClasses(row, active, isSubject)}
			{...rowProps(row, active)}
		>
			<RowCells
				columns={columns}
				row={row}
				sort={sort}
				message={fullWidth?.(row)}
			/>
		</tr>
	);
};

// Group rows break a long list into its natural parts, such as position groups, without boxing them
const GroupRow = ({ group, span }: { group: RowGroup; span: number }) => (
	<tr className="ds-group-row">
		<th scope="rowgroup" colSpan={span}>
			{group.label}
		</th>
	</tr>
);

const newGroup = <Row,>(
	rows: Row[],
	i: number,
	groupOf: ((row: Row) => RowGroup) | undefined,
) => {
	const group = groupOf?.(rows[i]!);
	const previous = i > 0 ? groupOf?.(rows[i - 1]!) : undefined;
	return group && group.key !== previous?.key ? group : undefined;
};

const TableBody = <Row,>({
	rows,
	rowKey,
	groupOf,
	...rest
}: BodyProps<Row>) => (
	<tbody>
		{rows.map((row, i) => {
			const group = newGroup(rows, i, groupOf);
			return (
				<Fragment key={rowKey(row)}>
					{group ? <GroupRow group={group} span={rest.columns.length} /> : null}
					<BodyRow row={row} {...rest} />
				</Fragment>
			);
		})}
	</tbody>
);

const FootRow = <Row,>({
	columns,
	pick,
	muted,
}: {
	columns: Column<Row>[];
	pick: (col: Column<Row>) => ReactNode;
	muted?: boolean;
}) => (
	<tr className={muted ? "ds-foot-note" : undefined}>
		{columns.map((col) => (
			<td key={col.key} className={ALIGN_CLASS[col.align ?? "right"]}>
				{pick(col)}
			</td>
		))}
	</tr>
);

const TableFoot = <Row,>({
	columns,
	rowCount,
}: {
	columns: Column<Row>[];
	rowCount: number;
}) =>
	(hasTotals(columns) || hasNotes(columns)) && rowCount > 0 ? (
		<tfoot>
			{hasTotals(columns) ? (
				<FootRow columns={columns} pick={(col) => col.total} />
			) : null}
			{hasNotes(columns) ? (
				<FootRow columns={columns} pick={(col) => col.note} muted />
			) : null}
		</tfoot>
	) : null;

// A manual order and a sort, or a drag across a group boundary, would contradict each other, so a reorderable table has neither
type OrderProps<Row> =
	| { reorder?: undefined }
	| { reorder: Reorder<Row>; sort?: never; groupOf?: never; selection?: never };

type TableProps<Row> = BodyProps<Row> &
	OrderProps<Row> & {
		dense?: boolean;
		scroll?: boolean;
		empty?: ReactNode;
		// Drop any column that has nothing to show in every row, such as a cost only known for some teams
		hideEmptyColumns?: boolean;
	};

const isBlank = (node: ReactNode) =>
	node === "" || node === null || node === undefined || node === false;

const filledColumns = <Row,>(columns: Column<Row>[], rows: Row[]) =>
	rows.length === 0
		? columns
		: columns.filter((col) => rows.some((row) => !isBlank(col.cell(row))));

const Body = <Row,>(body: BodyProps<Row> & OrderProps<Row>) =>
	body.reorder ? (
		<SortableBody
			rows={body.rows}
			rowKey={body.rowKey}
			columns={body.columns}
			reorder={body.reorder}
			isSubject={body.isSubject}
			fullWidth={body.fullWidth}
		/>
	) : (
		<TableBody {...body} />
	);

const visibleColumns = <Row,>(
	props: BodyProps<Row> & OrderProps<Row>,
	hideEmpty: boolean | undefined,
) =>
	hideEmpty
		? { ...props, columns: filledColumns(props.columns, props.rows) }
		: props;

type HeadProps<Row> = {
	columns: Column<Row>[];
	sort?: Sort;
	reorderable: boolean;
};

const TableHead = <Row,>({ columns, sort, reorderable }: HeadProps<Row>) => (
	<thead>
		<tr>
			{reorderable ? (
				<th className="ds-handle">
					<VisuallyHidden>{uiStrings().table.order}</VisuallyHidden>
				</th>
			) : null}
			{columns.map((col) => (
				<HeadCell key={col.key} col={col} sort={sort} />
			))}
		</tr>
	</thead>
);

const TableParts = <Row,>(body: BodyProps<Row> & OrderProps<Row>) => (
	<>
		<TableHead
			columns={body.columns}
			sort={body.sort}
			reorderable={Boolean(body.reorder)}
		/>
		<Body {...body} />
		<TableFoot columns={body.columns} rowCount={body.rows.length} />
	</>
);

// A data table from column definitions. The subject row (current season, own team) is tinted, totals sit in the footer. With a selection, rows are focusable and Enter or a click selects them. With a reorder, each row gets a handle and the order is the user's
export const Table = <Row,>({
	dense,
	scroll,
	empty,
	hideEmptyColumns,
	...props
}: TableProps<Row>) => {
	const body = visibleColumns(props, hideEmptyColumns);
	// Column headers over no rows say nothing, so an empty table is just its message
	if (body.rows.length === 0 && empty) {
		return <EmptyState>{empty}</EmptyState>;
	}
	return (
		<TableShell dense={dense} scroll={scroll}>
			<TableParts {...body} />
		</TableShell>
	);
};
