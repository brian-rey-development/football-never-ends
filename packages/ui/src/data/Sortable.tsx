import {
	DndContext,
	KeyboardSensor,
	MouseSensor,
	TouchSensor,
	closestCenter,
	useSensor,
	useSensors,
	type DragEndEvent,
} from "@dnd-kit/core";
import {
	SortableContext,
	arrayMove,
	sortableKeyboardCoordinates,
	useSortable,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import clsx from "clsx";
import { useState, type CSSProperties, type MouseEvent } from "react";
import { Icon } from "../text/Icon.tsx";
import type { Column } from "./tableTypes.ts";

export type Reorder<Row> = {
	onReorder: (rows: Row[]) => void;
	handleLabel: (row: Row) => string;
	// Rows above the cut are the ones that count, such as the starters of a depth chart
	cut?: number;
};

// A pointer has to travel a little before a drag starts, and a finger has to rest, so a plain click or a scroll is never read as a drag
const MOUSE_DISTANCE = 4;
const TOUCH_DELAY = 180;
const TOUCH_TOLERANCE = 6;

const swap = <Row,>(rows: Row[], a: number, b: number) =>
	rows.map((row, i) => (i === a ? rows[b]! : i === b ? rows[a]! : row));

const useReorderSensors = () =>
	useSensors(
		useSensor(MouseSensor, {
			activationConstraint: { distance: MOUSE_DISTANCE },
		}),
		useSensor(TouchSensor, {
			activationConstraint: { delay: TOUCH_DELAY, tolerance: TOUCH_TOLERANCE },
		}),
		useSensor(KeyboardSensor, {
			coordinateGetter: sortableKeyboardCoordinates,
		}),
	);

// Only the vertical move is kept, so a row slides along its column instead of floating over the table
const rowStyle = (
	transform: { y: number } | null,
	transition: string | undefined,
): CSSProperties | undefined =>
	transform
		? { transform: `translate3d(0, ${transform.y}px, 0)`, transition }
		: undefined;

type RowProps<Row> = {
	id: string;
	row: Row;
	index: number;
	columns: Column<Row>[];
	reorder: Reorder<Row>;
	picked: boolean;
	subject: boolean;
	onPick: (index: number) => void;
};

type HandleSortable = Pick<
	ReturnType<typeof useSortable>,
	"setActivatorNodeRef" | "attributes" | "listeners"
>;

type HandleCellProps = {
	sortable: HandleSortable;
	label: string;
	picked: boolean;
	onClick: (e: MouseEvent) => void;
};

const HandleCell = ({ sortable, label, picked, onClick }: HandleCellProps) => (
	<td className="ds-handle">
		<button
			type="button"
			ref={sortable.setActivatorNodeRef}
			{...sortable.attributes}
			{...sortable.listeners}
			aria-label={label}
			aria-pressed={picked}
			onClick={onClick}
		>
			<Icon name="selector" />
		</button>
	</td>
);

const RowCells = <Row,>({
	columns,
	row,
}: {
	columns: Column<Row>[];
	row: Row;
}) =>
	columns.map((col) => (
		<td
			key={col.key}
			className={clsx(
				col.align === "left" && "ds-left",
				col.align === "center" && "ds-center",
				col.wrap && "ds-wrap",
			)}
		>
			{col.cell(row)}
		</td>
	));

const SortableRow = <Row,>({
	id,
	row,
	index,
	columns,
	reorder,
	picked,
	subject,
	onPick,
}: RowProps<Row>) => {
	const sortable = useSortable({ id });
	// A mouse or touch click has a detail count, a keyboard activation does not, so Space and Enter stay with the keyboard drag
	const onClick = (e: MouseEvent) => {
		if (e.detail > 0) {
			onPick(index);
		}
	};
	return (
		<tr
			ref={sortable.setNodeRef}
			style={rowStyle(sortable.transform, sortable.transition)}
			className={clsx(
				subject && "ds-subject",
				sortable.isDragging && "ds-dragging",
				picked && "ds-picked",
				!sortable.isDragging && index + 1 === reorder.cut && "ds-cut",
			)}
		>
			<HandleCell
				sortable={sortable}
				label={reorder.handleLabel(row)}
				picked={picked}
				onClick={onClick}
			/>
			<RowCells columns={columns} row={row} />
		</tr>
	);
};

const makeDragEnd =
	<Row,>(
		ids: string[],
		rows: Row[],
		reorder: Reorder<Row>,
		setPicked: (picked: number | undefined) => void,
	) =>
	({ active, over }: DragEndEvent) => {
		setPicked(undefined);
		const from = ids.indexOf(String(active.id));
		const to = over ? ids.indexOf(String(over.id)) : from;
		if (from >= 0 && to >= 0 && from !== to) {
			reorder.onReorder(arrayMove(rows, from, to));
		}
	};

const makePick =
	<Row,>(
		rows: Row[],
		reorder: Reorder<Row>,
		picked: number | undefined,
		setPicked: (picked: number | undefined) => void,
	) =>
	(index: number) => {
		if (picked === undefined || picked === index) {
			setPicked(picked === index ? undefined : index);
			return;
		}
		setPicked(undefined);
		reorder.onReorder(swap(rows, picked, index));
	};

// Rows the user puts in order: drag a handle, or click one handle and then another to swap the two. The keyboard lifts a row with Space and moves it with the arrows
export const SortableBody = <Row,>({
	rows,
	rowKey,
	columns,
	reorder,
	isSubject,
}: {
	rows: Row[];
	rowKey: (row: Row) => string | number;
	columns: Column<Row>[];
	reorder: Reorder<Row>;
	isSubject?: (row: Row) => boolean;
}) => {
	const sensors = useReorderSensors();
	const [picked, setPicked] = useState<number | undefined>();
	const ids = rows.map((row) => String(rowKey(row)));
	const onPick = makePick(rows, reorder, picked, setPicked);
	return (
		<DndContext
			sensors={sensors}
			collisionDetection={closestCenter}
			onDragStart={() => setPicked(undefined)}
			onDragEnd={makeDragEnd(ids, rows, reorder, setPicked)}
		>
			<SortableContext items={ids} strategy={verticalListSortingStrategy}>
				<tbody>
					{rows.map((row, index) => (
						<SortableRow
							key={ids[index]}
							id={ids[index]!}
							row={row}
							index={index}
							columns={columns}
							reorder={reorder}
							picked={picked === index}
							subject={isSubject?.(row) ?? false}
							onPick={onPick}
						/>
					))}
				</tbody>
			</SortableContext>
		</DndContext>
	);
};
