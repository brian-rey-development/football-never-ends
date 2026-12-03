import clsx from "clsx";
import {
	isValidElement,
	use,
	type HTMLAttributes,
	type MouseEvent,
	type ReactNode,
} from "react";
import useClickable from "../../hooks/useClickable.tsx";
import {
	SortableHandle,
	SortableTableContext,
	type RenderRowProps,
} from "./sortableRows.tsx";
import { DataTableContext } from "./contexts.ts";
import type {
	DataTableRow,
	DataTableRowMetadata,
	MetadataType,
} from "./types.ts";

type MyRow = DataTableRow<MetadataType>;

type ClickableProps = {
	type?: string;
	disabled?: boolean;
	onChange?: () => void;
	onClick?: () => void;
};

const getClickable = (value: ReactNode) => {
	if (!isValidElement<ClickableProps>(value)) {
		return undefined;
	}
	const { type, props } = value;
	if (type === "input" && props.type === "checkbox" && props.onChange) {
		return { disabled: props.disabled, click: props.onChange };
	}
	if (type === "button" && props.onClick) {
		return { disabled: props.disabled, click: props.onClick };
	}
	return undefined;
};

const BulkSelectCheckbox = ({
	rowKey,
	metadata,
}: {
	rowKey: DataTableRow["key"];
	metadata: DataTableRowMetadata;
}) => {
	const { disableBulkSelectKeys, selectedRows } = use(DataTableContext);

	const onChange = () => {
		selectedRows.toggle(rowKey, metadata);
	};

	// Similar to singleCheckbox stuff below
	const onClickCell = (event: MouseEvent) => {
		if (
			event.target instanceof HTMLTableCellElement &&
			event.target.tagName === "TD" &&
			!disabled
		) {
			onChange();
		}
	};

	const checked = selectedRows.map.has(rowKey);
	const disabled = !!disableBulkSelectKeys?.has(rowKey);

	return (
		<td data-no-row-highlight onClick={onClickCell}>
			<input
				className="form-check-input"
				type="checkbox"
				checked={checked}
				disabled={disabled}
				onChange={onChange}
			/>
		</td>
	);
};

const Row = ({
	row,
	sortableRows,
}: {
	row: MyRow;
	sortableRows?: RenderRowProps;
}) => {
	const {
		clickable,
		highlightCols,
		isFiltered,
		showBulkSelectCheckboxes,
		showRowLabels,
		sortBys,
	} = use(DataTableContext);

	const { clicked, toggleClicked } = useClickable();

	let classNames;
	let disableSort;
	if (sortableRows || typeof row.classNames === "function") {
		const { disableRow, draggedIndex } = use(SortableTableContext);

		if (sortableRows && disableRow) {
			disableSort = disableRow(sortableRows.index);
		}

		if (typeof row.classNames === "function") {
			classNames = row.classNames({
				isDragged: draggedIndex !== undefined,
				isFiltered,
				sortBys,
			});
		}
	}
	if (typeof row.classNames !== "function") {
		classNames = row.classNames;
	}

	let seenColSpanToEnd = false;

	return (
		<tr
			className={clsx(classNames, {
				"table-warning": clickable && clicked,
				"opacity-0":
					sortableRows &&
					!sortableRows.overlay &&
					sortableRows.draggedIndex === sortableRows.index,
			})}
			onClick={clickable ? toggleClicked : undefined}
			// Not sure why this works to disable sorting for certain rows, but it seems to work!
			ref={disableSort ? undefined : sortableRows?.setNodeRef}
			style={sortableRows?.style}
		>
			{showBulkSelectCheckboxes ? (
				row.metadata ? (
					<BulkSelectCheckbox rowKey={row.key} metadata={row.metadata} />
				) : (
					<td />
				)
			) : null}
			{showRowLabels ? <td>{row.rowLabel}</td> : null}
			{sortableRows ? <SortableHandle {...sortableRows} /> : null}
			{row.data.map((cell, i) => {
				const value = cell ?? null;
				if (seenColSpanToEnd) {
					// If we've seen colSpanToEnd, don't render any more columns in this row
					return;
				}

				// Value is either the value, or an object containing the value as a property
				const isObjectCell = typeof value === "object" && value !== null;
				const actualValue: ReactNode =
					isObjectCell && Object.hasOwn(value, "value")
						? (value as { value: ReactNode }).value
						: (value as ReactNode);
				const cellOptions = isObjectCell ? value : undefined;

				const props: HTMLAttributes<HTMLTableCellElement> = {};
				const dataAttributes: Record<string, string> = {};
				let colSpan: number | undefined;

				const highlightCol = highlightCols.includes(i);
				if (cellOptions?.classNames) {
					props.className = clsx(
						cellOptions.classNames,
						highlightCol ? "sorting_highlight" : undefined,
					);
				} else if (highlightCol) {
					props.className = "sorting_highlight";
				}

				if (cellOptions?.colSpanToEnd) {
					colSpan = row.data.length - i;
					// eslint-disable-next-line react-hooks/immutability -- https://github.com/react/react/issues/31569
					seenColSpanToEnd = true;
				}
				if (cellOptions?.style) {
					props.style = cellOptions.style;
				}
				if (cellOptions?.title) {
					props.title = cellOptions.title;
				}

				const clickable = getClickable(actualValue);

				// Expand clickable area of checkboxes/buttons to the whole td - similar logic is elsewhere, search for singleCheckbox
				if (clickable) {
					props.onClick = (event: MouseEvent) => {
						if (
							event.target instanceof HTMLTableCellElement &&
							event.target.tagName === "TD" &&
							!clickable.disabled
						) {
							clickable.click();
						}
					};
					dataAttributes["data-no-row-highlight"] = "true";
				}

				if (cellOptions?.header) {
					return (
						<th key={i} {...props} {...dataAttributes} colSpan={colSpan}>
							{actualValue}
						</th>
					);
				}

				return (
					<td key={i} {...props} {...dataAttributes} colSpan={colSpan}>
						{actualValue}
					</td>
				);
			})}
		</tr>
	);
};

export default Row;
