import { csvFormat, csvParse } from "d3-dsv";
import {
	type ChangeEvent,
	type SetStateAction,
	useId,
	useRef,
	useState,
} from "react";
import { Dropdown } from "react-bootstrap";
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
import { godModeRequiredMessage } from "./SettingsFormOptions.tsx";
import clsx from "clsx";
import { downloadFile } from "../../util/downloadFile.ts";
import { confirm } from "../../util/confirm.tsx";
import { ImportFileButton } from "../../components/ImportFileButton.tsx";
import {
	getPercentages,
	isInvalidWeight,
	PERCENTAGE_HEADER,
	PercentageText,
	validateWeights,
} from "./WeightedRowsEditor.tsx";
import { Dialog } from "@fne/ui";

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
		variant="light-bordered"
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
	<button
		className="btn btn-light-bordered"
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
	</button>
);

const Controls = ({
	rows,
	position,
	setRows,
	type,
}: {
	rows: RowState[];
	position: "top" | "bottom";
	setRows: (rows: RowState[] | ((rows: RowState[]) => RowState[])) => void;
	type: RowType;
}) => {
	const id = useId();

	const [importErrorMessage, setImportErrorMessage] = useState<
		string | undefined
	>();

	return (
		<>
			<div className="d-flex justify-content-between">
				<div className="btn-group">
					<button
						className="btn btn-light-bordered"
						onClick={() => {
							const newRow: RowState =
								type === "injuries"
									? {
											id: Math.random(),
											name: T.newInjuryName,
											frequency: "1",
											games: "1",
										}
									: {
											id: Math.random(),
											reason: T.newTragicDeathReason,
											frequency: "1",
										};

							if (position === "top") {
								setRows((rows) => [newRow, ...rows]);
							} else {
								setRows((rows) => [...rows, newRow]);
							}
						}}
					>
						{C.add}
					</button>
					<Dropdown>
						<Dropdown.Toggle
							className="btn-light-bordered btn-light-bordered-group-right"
							variant="foo"
							id={`${id}-reset`}
						>
							{C.reset}
						</Dropdown.Toggle>

						<Dropdown.Menu>
							<Dropdown.Item
								onClick={async () => {
									const defaultRows = await toWorker(
										"main",
										`getDefault${helpers.upperCaseFirstLetter(type)}`,
										undefined,
									);
									setRows(formatRows(defaultRows));
								}}
							>
								{C.default}
							</Dropdown.Item>
							<Dropdown.Item
								onClick={() => {
									setRows([]);
								}}
							>
								{C.clear}
							</Dropdown.Item>
							<Dropdown.Item
								onClick={() => {
									setRows(
										rows.map((row) => {
											return {
												...row,
												frequency: "1",
											};
										}),
									);
								}}
							>
								{C.setAllWeights}
							</Dropdown.Item>
						</Dropdown.Menu>
					</Dropdown>
				</div>
				<div className="btn-group">
					<ImportButton
						setErrorMessage={setImportErrorMessage}
						setRows={setRows}
						type={type}
					/>
					<ExportButton rows={rows} type={type} />
				</div>
			</div>

			{importErrorMessage ? (
				<div className="text-danger mt-3">{importErrorMessage}</div>
			) : null}
		</>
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

	const handleChange =
		(key: "name" | "frequency" | "games" | "reason", i: number) =>
		(event: ChangeEvent<HTMLInputElement>) => {
			setRows((rows) =>
				rows.map((row, j) =>
					i === j ? Object.assign({}, row, { [key]: event.target.value }) : row,
				),
			);
		};

	const title = disabled ? godModeRequiredMessage(godModeRequired) : undefined;

	const percentages = getPercentages(rows.map((row) => row.frequency));

	return (
		<>
			<button
				className="btn btn-secondary"
				type="button"
				disabled={disabled}
				title={title}
				onClick={handleShow}
			>
				{C.customize}
			</button>

			<Dialog
				open={show}
				onClose={handleCancel}
				size={type === "injuries" ? "sm" : "xl"}
				title={type === "injuries" ? T.injuriesTitle : T.tragicDeathsTitle}
				footer={
					<>
						<button className="btn btn-secondary" onClick={handleCancel}>
							{copy.buttons.cancel}
						</button>
						<button
							className="btn btn-primary"
							onClick={handleSave}
							disabled={rows.length === 0}
						>
							{copy.buttons.save}
						</button>
					</>
				}
			>
				<p>{type === "injuries" ? T.injuriesIntro : T.tragicDeathsIntro}</p>
				{type === "injuries" ? (
					<p>{T.gamesHelp}</p>
				) : (
					<p>{richInline(T.tragicDeathsHelp)}</p>
				)}

				<Controls position="top" rows={rows} setRows={setRows} type={type} />

				{rows.length > 0 ? (
					<form onSubmit={handleSave} className="my-3">
						<input type="submit" className="d-none" />
						<div className="row g-2" style={{ marginRight: 22 }}>
							{type === "injuries" ? (
								<>
									<div className="col-5 col-sm-6">{C.name}</div>
									<div className="col-3 col-sm-2">{C.weight}</div>
									<div className="d-none d-sm-block col-sm-2 text-end text-nowrap">
										{PERCENTAGE_HEADER}
									</div>
									<div className="col-4 col-sm-2">{copy.terms.games.label}</div>
								</>
							) : (
								<>
									<div className="col-9 col-sm-7 col-md-8 col-xl-10">
										{T.columnReason}
									</div>
									<div className="col-3 col-sm-2 col-md-2 col-xl-1">
										{C.weight}
									</div>
									<div className="d-none d-sm-block col-sm-3 col-md-2 col-xl-1 text-end text-nowrap">
										{PERCENTAGE_HEADER}
									</div>
								</>
							)}
						</div>
						{/* <AnimatePresence mode="popLayout" initial={false}> */}
						{rows.map((row, i) => {
							/*
									Would be nice to animate this, but there seem to sometimes be artifacts after a deleted row is removed :( https://discord.com/channels/290013534023057409/290015591216054273/1017153689972133992
									Maybe related to https://github.com/framer/motion/issues/1624 https://github.com/framer/motion/issues/1534
									<m.div
										key={row.id}
										initial={{ opacity: 0, y: -38 }}
										animate={{ opacity: 1, y: 0 }}
										exit={{ opacity: 0 }}
										layout
										transition={{ duration: 0.2, type: "tween" }}
									>*/
							return (
								<div key={row.id} className="d-flex">
									<div className="row g-2 flex-grow-1" key={i}>
										{"name" in row ? (
											<>
												<div className="col-5 col-sm-6">
													<input
														type="text"
														className="form-control"
														value={row.name}
														onChange={handleChange("name", i)}
													/>
												</div>
												<div className="col-3 col-sm-2">
													<input
														type="text"
														className={clsx("form-control", {
															"is-invalid": isInvalidWeight(
																helpers.localeParseFloat(row.frequency),
															),
														})}
														value={row.frequency}
														onChange={handleChange("frequency", i)}
													/>
												</div>
												<div className="d-none d-sm-block col-sm-2">
													<PercentageText value={percentages[i]!} />
												</div>
												<div className="col-4 col-sm-2">
													<input
														type="text"
														className={clsx("form-control", {
															"is-invalid": isInvalidGames(
																helpers.localeParseFloat(row.games),
															),
														})}
														value={row.games}
														onChange={handleChange("games", i)}
													/>
												</div>
											</>
										) : (
											<>
												<div className="col-9 col-sm-7 col-md-8 col-xl-10">
													<input
														type="text"
														className="form-control"
														value={row.reason}
														onChange={handleChange("reason", i)}
													/>
												</div>
												<div className="col-3 col-sm-2 col-md-2 col-xl-1">
													<input
														type="text"
														className={clsx("form-control", {
															"is-invalid": isInvalidWeight(
																helpers.localeParseFloat(row.frequency),
															),
														})}
														value={row.frequency}
														onChange={handleChange("frequency", i)}
													/>
												</div>
												<div className="d-none d-sm-block col-sm-3 col-md-2 col-xl-1">
													<PercentageText value={percentages[i]!} />
												</div>
											</>
										)}
									</div>
									<button
										className="text-danger btn btn-link ps-2 pe-0 border-0"
										onClick={() => {
											setRows((rows) => rows.filter((row2) => row2 !== row));
										}}
										style={{ fontSize: 20 }}
										title={copy.buttons.delete}
										aria-label={copy.buttons.delete}
										type="button"
									>
										<span className="glyphicon glyphicon-remove" />
									</button>
								</div>
							);
						})}
					</form>
				) : (
					<div className="mt-3 text-danger">{mustDefineText(type)}</div>
				)}

				{rows.length > 0 ? (
					<Controls
						position="bottom"
						rows={rows}
						setRows={setRows}
						type={type}
					/>
				) : null}
			</Dialog>
		</>
	);
};

export default RowsEditor;
