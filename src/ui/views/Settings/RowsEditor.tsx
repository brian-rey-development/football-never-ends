import { csvFormat, csvParse } from "d3-dsv";
import { type FormEvent, type SetStateAction, useRef, useState } from "react";
import type {
	InjuriesSetting,
	TragicDeaths,
} from "../../../common/types/gameAttributes.ts";
import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { helpers } from "../../util/helpers.ts";
import { getField } from "../../../common/utils.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { godModeRequiredMessage } from "./godModeMessage.ts";
import { downloadFile } from "../../util/downloadFile.ts";
import { confirm } from "../../util/confirm.tsx";
import { ImportFileButton } from "../../components/ImportFileButton.tsx";
import { getPercentages, validateWeights } from "./weights.ts";
import { ResetMenu } from "./ResetMenu.tsx";
import { DeleteButton, ErrorLine, WeightField } from "./rowParts.tsx";
import {
	Button,
	Cluster,
	Dialog,
	FormTable,
	Stack,
	Table,
	TextField,
	ValueField,
	VisuallyHidden,
	type Column,
} from "@fne/ui";

const T = copy.settings.editors.rows;
const C = copy.settings.editors.common;

const isInvalidGames = (games: number) => Number.isNaN(games) || games <= 0;

type RowType = "injuries" | "tragicDeaths";

type Rows<Type> = Type extends "injuries" ? InjuriesSetting : TragicDeaths;

// Weights and games are text while they are edited, and the id keeps a row's identity when others are added or removed
type InjuryRowState = {
	id: number;
	name: string;
	frequency: string;
	games: string;
};
type TragicDeathRowState = {
	id: number;
	reason: string;
	frequency: string;
};
type RowState = InjuryRowState | TragicDeathRowState;

const formatRows = (rows: InjuriesSetting | TragicDeaths): RowState[] =>
	rows.map((row) =>
		"name" in row
			? {
					id: Math.random(),
					name: row.name,
					frequency: String(row.frequency),
					games: String(row.games),
				}
			: {
					id: Math.random(),
					reason: row.reason,
					frequency: String(row.frequency),
				},
	);

// CSV columns, which call frequency "weight" like the UI does. Files exported before that used "frequency", which is still accepted on import
const getCsvColumns = (type: RowType) =>
	type === "injuries" ? ["name", "weight", "games"] : ["reason", "weight"];

const csvColumnToStateKey = (column: string) =>
	column === "weight" ? "frequency" : column;

// Keeps only the expected columns, named like the state
const csvRowsToState = (
	type: RowType,
	rows: Record<string, string | undefined>[],
): RowState[] =>
	rows.map((row) =>
		type === "injuries"
			? {
					id: Math.random(),
					name: row.name ?? "",
					frequency: row.frequency ?? "",
					games: row.games ?? "",
				}
			: {
					id: Math.random(),
					reason: row.reason ?? "",
					frequency: row.frequency ?? "",
				},
	);

const ImportButton = ({
	setErrorMessage,
	setRows,
	type,
}: {
	setErrorMessage: (errorMessage?: string) => void;
	setRows: (rows: RowState[]) => void;
	type: RowType;
}) => (
	<ImportFileButton
		accept=".csv,text/csv"
		withFile={(file) => {
			setErrorMessage();

			const reader = new window.FileReader();
			reader.readAsText(file);

			reader.onload = (event2) => {
				try {
					if (typeof reader.result !== "string") {
						throw new Error(C.readFailed);
					}
					const rows = csvParse(reader.result);

					const columns = getCsvColumns(type);

					const weightColumn = rows.columns.includes("weight")
						? "weight"
						: "frequency";
					const getFileColumn = (column: string) =>
						column === "weight" ? weightColumn : column;

					for (const column of columns) {
						if (!rows.columns.includes(getFileColumn(column))) {
							setErrorMessage(
								fill(T.csvColumns, { columns: columns.join(", ") }),
							);
							return;
						}
					}

					// Keep only the expected columns, named like the state
					const renamedRows = rows.map((row) =>
						Object.fromEntries(
							columns.map((column) => [
								csvColumnToStateKey(column),
								row[getFileColumn(column)],
							]),
						),
					);
					setRows(csvRowsToState(type, renamedRows));
				} catch (error) {
					setErrorMessage(error.message);
					return;
				}
			};

			reader.onerror = () => {
				setErrorMessage(C.readFailed);
			};
		}}
	/>
);

const ExportButton = ({ rows, type }: { rows: RowState[]; type: RowType }) => (
	<Button
		onClick={() => {
			const columns = getCsvColumns(type);
			const output = csvFormat(
				rows.map((row) => {
					const csvRow: Record<string, unknown> = {};
					for (const column of columns) {
						csvRow[column] = getField(row, csvColumnToStateKey(column));
					}
					return csvRow;
				}),
				columns,
			);

			downloadFile(`${type}.csv`, output, "text/csv");
		}}
	>
		{C.export}
	</Button>
);

const newRowOf = (type: RowType): RowState =>
	type === "injuries"
		? { id: Math.random(), name: T.newInjuryName, frequency: "1", games: "1" }
		: { id: Math.random(), reason: T.newTragicDeathReason, frequency: "1" };

type SetRows = (rows: RowState[] | ((rows: RowState[]) => RowState[])) => void;

const resetToDefault = async (type: RowType, setRows: SetRows) => {
	const defaultRows = await toWorker(
		"main",
		`getDefault${helpers.upperCaseFirstLetter(type)}`,
		undefined,
	);
	setRows(formatRows(defaultRows));
};

const Controls = ({
	rows,
	position,
	setRows,
	type,
}: {
	rows: RowState[];
	position: "top" | "bottom";
	setRows: SetRows;
	type: RowType;
}) => {
	const [importErrorMessage, setImportErrorMessage] = useState<
		string | undefined
	>();
	const addRow = () => {
		const newRow = newRowOf(type);
		setRows((rows) =>
			position === "top" ? [newRow, ...rows] : [...rows, newRow],
		);
	};

	return (
		<Stack gap="sm">
			<Cluster gap="sm" spread>
				<Cluster gap="xs">
					<Button onClick={addRow}>{C.add}</Button>
					<ResetMenu
						onDefault={() => void resetToDefault(type, setRows)}
						onClear={() => setRows([])}
						onSetAllWeights={() =>
							setRows(rows.map((row) => ({ ...row, frequency: "1" })))
						}
					/>
				</Cluster>
				<Cluster gap="xs">
					<ImportButton
						setErrorMessage={setImportErrorMessage}
						setRows={setRows}
						type={type}
					/>
					<ExportButton rows={rows} type={type} />
				</Cluster>
			</Cluster>
			{importErrorMessage ? <ErrorLine>{importErrorMessage}</ErrorLine> : null}
		</Stack>
	);
};

const mustDefineText = (type: RowType) =>
	type === "injuries" ? T.mustDefineInjury : T.mustDefineTragicDeath;

const parseAndValidate = (
	type: RowType,
	rowsState: RowState[],
): InjuriesSetting | TragicDeaths => {
	const getName = (row: RowState): string =>
		"name" in row ? row.name : row.reason;

	validateWeights(
		rowsState,
		getName,
		type === "injuries" ? T.injuryDescription : T.tragicDeathDescription,
	);

	for (const row of rowsState) {
		if ("games" in row && isInvalidGames(helpers.localeParseFloat(row.games))) {
			throw new Error(fill(T.invalidGames, { name: getName(row) }));
		}
	}

	if (rowsState.length === 0) {
		throw new Error(mustDefineText(type));
	}

	if (type === "injuries") {
		return rowsState.flatMap((row) =>
			"name" in row
				? [
						{
							name: row.name,
							frequency: helpers.localeParseFloat(row.frequency),
							games: helpers.localeParseFloat(row.games),
						},
					]
				: [],
		);
	}

	return rowsState.flatMap((row) =>
		"reason" in row
			? [
					{
						reason: row.reason,
						frequency: helpers.localeParseFloat(row.frequency),
					},
				]
			: [],
	);
};

type Item = { index: number; row: RowState; percentage: string | undefined };

type Edit = (index: number, patch: Partial<RowState>) => void;

const textOf = (row: RowState) => ("name" in row ? row.name : row.reason);

const textColumn = (
	key: "name" | "reason",
	label: string,
	edit: Edit,
): Column<Item> => ({
	key,
	label,
	align: "left",
	fill: true,
	cell: ({ index, row }) => (
		<TextField
			label={label}
			value={textOf(row)}
			onChange={(value) => edit(index, { [key]: value })}
		/>
	),
});

const gamesColumn = (edit: Edit): Column<Item> => ({
	key: "games",
	label: copy.terms.games.label,
	cell: ({ index, row }) =>
		"games" in row ? (
			<ValueField
				label={copy.terms.games.label}
				inputMode="numeric"
				value={row.games}
				aria-invalid={isInvalidGames(helpers.localeParseFloat(row.games))}
				onChange={(event) => edit(index, { games: event.target.value })}
			/>
		) : null,
});

const columnsFor = (
	type: RowType,
	edit: Edit,
	remove: (index: number) => void,
): Column<Item>[] => [
	type === "injuries"
		? textColumn("name", C.name, edit)
		: textColumn("reason", T.columnReason, edit),
	{
		key: "weight",
		label: C.weight,
		cell: ({ index, row }) => (
			<WeightField
				value={row.frequency}
				onChange={(frequency) => edit(index, { frequency })}
			/>
		),
	},
	{
		key: "probability",
		label: C.probability,
		cell: ({ percentage }) => percentage,
	},
	...(type === "injuries" ? [gamesColumn(edit)] : []),
	{
		key: "delete",
		label: <VisuallyHidden>{copy.buttons.delete}</VisuallyHidden>,
		cell: ({ index }) => <DeleteButton onClick={() => remove(index)} />,
	},
];

const RowsTable = ({
	rows,
	type,
	edit,
	remove,
	onSubmit,
}: {
	rows: RowState[];
	type: RowType;
	edit: Edit;
	remove: (index: number) => void;
	onSubmit: (event: FormEvent) => void;
}) => {
	const percentages = getPercentages(rows.map((row) => row.frequency));
	const items = rows.map((row, index) => ({
		index,
		row,
		percentage: percentages[index],
	}));
	return (
		<form onSubmit={onSubmit}>
			<input type="submit" hidden />
			<FormTable>
				<Table
					dense
					rows={items}
					rowKey={(item) => item.row.id}
					columns={columnsFor(type, edit, remove)}
				/>
			</FormTable>
		</form>
	);
};

const RowsEditor = <Type extends RowType>({
	defaultValue,
	disabled,
	godModeRequired,
	onChange,
	type,
}: {
	defaultValue: Rows<Type>;
	disabled: boolean;
	godModeRequired?: "always" | "existingLeagueOnly";
	onChange: (rows: Rows<Type>) => void;
	type: Type;
}) => {
	const [show, setShow] = useState(false);
	const [rows, setRowsRaw] = useState(() => formatRows(defaultValue));
	const [dirty, setDirty] = useState(false);
	const lastSavedRows = useRef<RowState[] | undefined>(undefined);

	const setRows = (rows: SetStateAction<RowState[]>) => {
		setRowsRaw(rows);
		setDirty(true);
	};

	const handleShow = () => setShow(true);

	const handleCancel = async () => {
		if (dirty) {
			const result = await confirm(C.discardConfirm, {
				okText: copy.settings.discard,
				cancelText: copy.buttons.cancel,
			});
			if (!result) {
				return;
			}

			// Reset for next time
			setRowsRaw(lastSavedRows.current ?? formatRows(defaultValue));
			setDirty(false);
		}

		setShow(false);
	};

	const handleSave = (event: {
		preventDefault: () => void;
		stopPropagation: () => void;
	}) => {
		event.preventDefault();

		// Don't submit parent form
		event.stopPropagation();

		let parsed;
		try {
			parsed = parseAndValidate(type, rows);
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
			return;
		}

		// Save for next time
		lastSavedRows.current = rows;
		setDirty(false);

		setShow(false);

		onChange(parsed as Rows<Type>); // parseAndValidate builds the rows for this type
	};

	const edit = (index: number, patch: Partial<RowState>) => {
		setRows((rows) =>
			rows.map((row, j) => (index === j ? { ...row, ...patch } : row)),
		);
	};

	const reason = godModeRequiredMessage(godModeRequired);

	return (
		<>
			<Button disabled={disabled} reason={reason} onClick={handleShow}>
				{C.customize}
			</Button>

			<Dialog
				open={show}
				onClose={handleCancel}
				size={type === "injuries" ? "md" : "xl"}
				title={type === "injuries" ? T.injuriesTitle : T.tragicDeathsTitle}
				footer={
					<>
						<Button onClick={handleCancel}>{copy.buttons.cancel}</Button>
						<Button
							variant="primary"
							onClick={handleSave}
							disabled={rows.length === 0}
							reason={copy.settings.unavailable.noRows}
						>
							{copy.buttons.save}
						</Button>
					</>
				}
			>
				<Stack gap="md">
					<p>{type === "injuries" ? T.injuriesIntro : T.tragicDeathsIntro}</p>
					{type === "injuries" ? (
						<p>{T.gamesHelp}</p>
					) : (
						<p>{richInline(T.tragicDeathsHelp)}</p>
					)}

					<Controls position="top" rows={rows} setRows={setRows} type={type} />

					{rows.length > 0 ? (
						<RowsTable
							rows={rows}
							type={type}
							edit={edit}
							remove={(index) =>
								setRows((rows) => rows.filter((_row, j) => j !== index))
							}
							onSubmit={handleSave}
						/>
					) : (
						<ErrorLine>{mustDefineText(type)}</ErrorLine>
					)}

					{rows.length > 0 ? (
						<Controls
							position="bottom"
							rows={rows}
							setRows={setRows}
							type={type}
						/>
					) : null}
				</Stack>
			</Dialog>
		</>
	);
};

export default RowsEditor;
