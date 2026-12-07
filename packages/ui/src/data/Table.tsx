import { VisuallyHidden } from "../text/VisuallyHidden.tsx";
import { fill, uiStrings } from "../host.ts";
import type { Align, Column, RowGroup, Sort, SortDir } from "./tableTypes.ts";
import clsx from "clsx";
import {
	Fragment,
	useLayoutEffect,
	useRef,
	useState,
	type KeyboardEvent,
	type MouseEvent as ReactMouseEvent,
	type ReactNode,
} from "react";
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

// From this many rows the header leaves the screen before the rows do, so it pins under the top bar
const STICKY_ROWS = 20;

// A header can only pin to the window when nothing scrolls sideways around it, so it pins only while the table fits its width
const useFitsWidth = (enabled: boolean) => {
	const ref = useRef<HTMLDivElement>(null);
	const [fits, setFits] = useState(false);
	useLayoutEffect(() => {
		const wrap = ref.current;
		if (!enabled || !wrap) {
			return;
		}
		const check = () =>
			setFits((wrap.firstElementChild?.scrollWidth ?? 0) <= wrap.clientWidth);
		check();
		const observer = new ResizeObserver(check);
		observer.observe(wrap);
		return () => observer.disconnect();
	}, [enabled]);
	return { ref, fits: enabled && fits };
};

// The table shell every data table shares: scroll wrapper, sticky first column, right-aligned figures by default
export const TableShell = ({
	dense,
	scroll,
	sticky,
	className,
	children,
}: {
	dense?: boolean;
	// Holds a long list to the viewport's height with the header pinned, so the blocks above it stay in sight while it scrolls
	scroll?: boolean;
	// Pins the header under the top bar while a long list scrolls with the page
	sticky?: boolean;
	className?: string;
	children: ReactNode;
}) => {
	const { ref, fits } = useFitsWidth(Boolean(sticky) && !scroll);
	return (
		<div
			ref={ref}
			className={clsx(
				"ds-table-wrap",
				scroll && "ds-table-scroll",
				fits && "ds-table-sticky",
			)}
		>
			<table className={clsx("ds-table", dense && "ds-table-dense", className)}>
				{children}
			</table>
		</div>
	);
};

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
	inspect?: Inspect<Row>;
	check?: Check<Row>;
	// Buttons or a menu that act on one row, in a last column of their own. A click there never selects or inspects the row
	rowActions?: (row: Row) => ReactNode;
	sort?: Sort;
	// A row that is one message across every column after its first, such as an event between games. Return undefined for an ordinary row
	fullWidth?: (row: Row) => ReactNode | undefined;
};

// Picks the one row the page is about, such as the game a chart follows
type Selection<Row> = {
	isSelected: (row: Row) => boolean;
	onSelect: (row: Row) => void;
	canSelect?: (row: Row) => boolean;
};

// Opens a row in the side sheet. The open row keeps an accent edge while the sheet shows it
type Inspect<Row> = {
	isOpen: (row: Row) => boolean;
	onInspect: (row: Row) => void;
	name: (row: Row) => string;
};

// Marks rows for an action on several at once, through a checkbox column of their own
type Check<Row> = {
	isChecked: (row: Row) => boolean;
	onCheck: (row: Row, checked: boolean) => void;
	allChecked: boolean;
	onCheckAll: (checked: boolean) => void;
	name: (row: Row) => string;
};

// Rows that cannot be picked, such as a game already played, stay plain instead of looking clickable
const activeSelection = <Row,>(
	row: Row,
	selection: Selection<Row> | undefined,
) =>
	selection && (selection.canSelect?.(row) ?? true) ? selection : undefined;

const SELECT_KEYS = new Set(["Enter", " "]);

type Pick = { on: () => void; state: Record<string, boolean> };

const pickOf = <Row,>(
	row: Row,
	selection: Selection<Row> | undefined,
	inspect: Inspect<Row> | undefined,
): Pick | undefined => {
	if (inspect) {
		const open = inspect.isOpen(row);
		return {
			on: () => inspect.onInspect(row),
			state: { "aria-current": open },
		};
	}
	return selection
		? {
				on: () => selection.onSelect(row),
				state: { "aria-selected": selection.isSelected(row) },
			}
		: undefined;
};

// A click on a control inside a row, such as a checkbox in a cell, belongs to that control and never selects or inspects the row
const CONTROLS = "input, label, select, textarea, button";

const rowProps = (pick: Pick | undefined) =>
	pick
		? {
				tabIndex: 0,
				...pick.state,
				onClick: (e: ReactMouseEvent<HTMLTableRowElement>) => {
					if (!(e.target instanceof Element && e.target.closest(CONTROLS))) {
						pick.on();
					}
				},
				onKeyDown: (e: KeyboardEvent<HTMLTableRowElement>) => {
					if (e.target === e.currentTarget && SELECT_KEYS.has(e.key)) {
						e.preventDefault();
						pick.on();
					}
				},
			}
		: {};

// A click on a checkbox or a row action belongs to that control, not to the row around it
const stopRow = (e: { stopPropagation: () => void }) => e.stopPropagation();

const CheckCell = <Row,>({ row, check }: { row: Row; check: Check<Row> }) => (
	<td className="ds-check-cell" onClick={stopRow} onKeyDown={stopRow}>
		<input
			type="checkbox"
			checked={check.isChecked(row)}
			aria-label={fill(uiStrings().table.check, { name: check.name(row) })}
			onChange={(e) => check.onCheck(row, e.target.checked)}
		/>
	</td>
);

const ActionsCell = ({ children }: { children: ReactNode }) => (
	<td className="ds-row-actions" onClick={stopRow} onKeyDown={stopRow}>
		{children}
	</td>
);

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
	{ active, inspect, isSubject }: RowState<Row>,
) =>
	clsx(
		isSubject?.(row) && "ds-subject",
		(active || inspect) && "ds-selectable",
		active?.isSelected(row) && "ds-selected",
		inspect?.isOpen(row) && "ds-inspected",
	);

type RowState<Row> = {
	active: Selection<Row> | undefined;
	inspect: Inspect<Row> | undefined;
	isSubject: ((row: Row) => boolean) | undefined;
};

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

const BodyRow = <Row,>(props: RowProps<Row> & { rowId: string | number }) => {
	const { row, columns, sort, fullWidth, check, rowActions, inspect } = props;
	const active = activeSelection(row, props.selection);
	const state = { active, inspect, isSubject: props.isSubject };
	return (
		<tr
			data-row={props.rowId}
			className={rowClasses(row, state)}
			{...rowProps(pickOf(row, active, inspect))}
		>
			{check ? <CheckCell row={row} check={check} /> : null}
			<RowCells
				columns={columns}
				row={row}
				sort={sort}
				message={fullWidth?.(row)}
			/>
			{rowActions ? <ActionsCell>{rowActions(row)}</ActionsCell> : null}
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

const spanOf = <Row,>(props: Omit<BodyProps<Row>, "rows" | "rowKey">) =>
	props.columns.length +
	Number(Boolean(props.check)) +
	Number(Boolean(props.rowActions));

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
					{group ? <GroupRow group={group} span={spanOf(rest)} /> : null}
					<BodyRow row={row} rowId={rowKey(row)} {...rest} />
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
	check?: Check<Row>;
	actions: boolean;
};

const CheckAll = <Row,>({ check }: { check: Check<Row> }) => (
	<th className="ds-check-cell">
		<input
			type="checkbox"
			checked={check.allChecked}
			aria-label={uiStrings().table.checkAll}
			onChange={(e) => check.onCheckAll(e.target.checked)}
		/>
	</th>
);

const HiddenHead = ({
	className,
	label,
}: {
	className: string;
	label: string;
}) => (
	<th className={className}>
		<VisuallyHidden>{label}</VisuallyHidden>
	</th>
);

const TableHead = <Row,>({
	columns,
	sort,
	reorderable,
	check,
	actions,
}: HeadProps<Row>) => (
	<thead>
		<tr>
			{reorderable ? (
				<HiddenHead className="ds-handle" label={uiStrings().table.order} />
			) : null}
			{check ? <CheckAll check={check} /> : null}
			{columns.map((col) => (
				<HeadCell key={col.key} col={col} sort={sort} />
			))}
			{actions ? (
				<HiddenHead
					className="ds-row-actions"
					label={uiStrings().table.actions}
				/>
			) : null}
		</tr>
	</thead>
);

// The checkbox and action columns have nothing to total, so the footer leaves an empty cell under each
const footColumns = <Row,>(body: BodyProps<Row>): Column<Row>[] => [
	...(body.check ? [blankColumn<Row>("check")] : []),
	...body.columns,
	...(body.rowActions ? [blankColumn<Row>("actions")] : []),
];

const blankColumn = <Row,>(key: string): Column<Row> => ({
	key: `ds-${key}`,
	label: null,
	cell: () => null,
});

const TableParts = <Row,>(body: BodyProps<Row> & OrderProps<Row>) => (
	<>
		<TableHead
			columns={body.columns}
			sort={body.sort}
			reorderable={Boolean(body.reorder)}
			check={body.check}
			actions={Boolean(body.rowActions)}
		/>
		<Body {...body} />
		<TableFoot columns={footColumns(body)} rowCount={body.rows.length} />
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
		<TableShell
			dense={dense}
			scroll={scroll}
			sticky={body.rows.length >= STICKY_ROWS}
		>
			<TableParts {...body} />
		</TableShell>
	);
};
