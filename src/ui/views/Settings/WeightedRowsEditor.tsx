import { type FormEvent, useMemo } from "react";
import {
	Button,
	Cluster,
	FormTable,
	Stack,
	Table,
	TextField,
	VisuallyHidden,
	type Column,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { orderBy } from "../../../common/utils.ts";
import { ResetMenu } from "./ResetMenu.tsx";
import { DeleteButton, ErrorLine, WeightField } from "./rowParts.tsx";
import { SortButton } from "./SortButton.tsx";
import type { PLAYER_BIO_INFO_SORT_DEFAULT } from "./playerBioInfoState.ts";
import { getPercentages, type WeightedRow } from "./weights.ts";

const T = copy.settings.editors.common;

type SortDirection = "asc" | "desc";

type SortByName = (
	rows: WeightedRow[],
	direction: SortDirection,
) => WeightedRow[];

const sortByNameAlphabetically: SortByName = (rows, direction) =>
	orderBy(rows, "name", direction);

type SortProps = {
	// Undefined means the sort is not remembered
	sortStorageKey?: keyof typeof PLAYER_BIO_INFO_SORT_DEFAULT;

	// Defaults to alphabetical
	sortByName?: SortByName;
};

type ControlsProps = {
	defaultRows: WeightedRow[] | undefined;
	nameLabel: string;
	newRowName: string;
	position: "top" | "bottom";
	rows: WeightedRow[];
	onChange: (rows: WeightedRow[]) => void;
} & SortProps;

const Controls = ({
	defaultRows,
	nameLabel,
	newRowName,
	position,
	rows,
	sortByName = sortByNameAlphabetically,
	sortStorageKey,
	onChange,
}: ControlsProps) => {
	const addRow = () => {
		const newRow = { name: newRowName, frequency: "1" };
		onChange(position === "top" ? [newRow, ...rows] : [...rows, newRow]);
	};
	const sortRows = (field: "name" | "frequency", direction: SortDirection) =>
		onChange(
			field === "name"
				? sortByName(rows, direction)
				: orderBy(
						rows,
						(row) => helpers.localeParseFloat(row.frequency),
						direction,
					),
		);

	return (
		<Cluster gap="xs">
			<Button onClick={addRow}>{T.add}</Button>
			<ResetMenu
				onDefault={defaultRows ? () => onChange(defaultRows) : undefined}
				onClear={() => onChange([])}
				onSetAllWeights={() =>
					onChange(rows.map((row) => ({ ...row, frequency: "1" })))
				}
			/>
			<SortButton
				nameField="name"
				nameLabel={nameLabel}
				storageKey={sortStorageKey}
				onClick={sortRows}
			/>
		</Cluster>
	);
};

type EditorProps = {
	// Undefined means there is no default to reset to
	defaultRows: WeightedRow[] | undefined;

	// Shown instead of the list when there are no rows
	emptyMessage?: string;

	nameLabel: string;
	newRowName: string;
	rows: WeightedRow[];
	onChange: (rows: WeightedRow[]) => void;
	onSubmit: (event: FormEvent) => void;
} & SortProps;

type RowEdit = (index: number, patch: Partial<WeightedRow>) => void;

type Item = { index: number; row: WeightedRow; percentage: string | undefined };

type ColumnsArgs = {
	nameLabel: string;
	edit: RowEdit;
	remove: (index: number) => void;
};

const columnsOf = ({
	nameLabel,
	edit,
	remove,
}: ColumnsArgs): Column<Item>[] => [
	{
		key: "name",
		label: nameLabel,
		align: "left",
		fill: true,
		cell: ({ index, row }) => (
			<TextField
				label={nameLabel}
				value={row.name}
				onChange={(name) => edit(index, { name })}
			/>
		),
	},
	{
		key: "weight",
		label: T.weight,
		cell: ({ index, row }) => (
			<WeightField
				value={row.frequency}
				onChange={(frequency) => edit(index, { frequency })}
			/>
		),
	},
	{
		key: "probability",
		label: T.probability,
		cell: ({ percentage }) => percentage,
	},
	{
		key: "delete",
		label: <VisuallyHidden>{copy.buttons.delete}</VisuallyHidden>,
		cell: ({ index }) => <DeleteButton onClick={() => remove(index)} />,
	},
];

// Editable list of values with weights, with add/reset/sort controls above and below
export const WeightedRowsEditor = ({
	defaultRows,
	emptyMessage,
	nameLabel,
	newRowName,
	rows,
	sortByName,
	sortStorageKey,
	onChange,
	onSubmit,
}: EditorProps) => {
	// Name lists can be long, so only recompute when a weight changes, not a name
	const weightsJson = JSON.stringify(rows.map((row) => row.frequency));
	const percentages = useMemo(
		() => getPercentages(JSON.parse(weightsJson)),
		[weightsJson],
	);
	const edit: RowEdit = (index, patch) =>
		onChange(rows.map((row, j) => (j === index ? { ...row, ...patch } : row)));
	const controlsProps = {
		defaultRows,
		nameLabel,
		newRowName,
		rows,
		sortByName,
		sortStorageKey,
		onChange,
	};

	const items = rows.map((row, index) => ({
		index,
		row,
		percentage: percentages[index],
	}));
	const columns = columnsOf({
		nameLabel,
		edit,
		remove: (index) => onChange(rows.filter((_row, j) => j !== index)),
	});

	if (rows.length === 0) {
		return (
			<Stack gap="sm">
				<Controls {...controlsProps} position="top" />
				{emptyMessage === undefined ? null : (
					<ErrorLine>{emptyMessage}</ErrorLine>
				)}
			</Stack>
		);
	}

	return (
		<Stack gap="sm">
			<Controls {...controlsProps} position="top" />
			<form onSubmit={onSubmit}>
				<input type="submit" hidden />
				<FormTable>
					<Table
						dense
						rows={items}
						rowKey={(item) => item.index}
						columns={columns}
					/>
				</FormTable>
			</form>
			<Controls {...controlsProps} position="bottom" />
		</Stack>
	);
};
