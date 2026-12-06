import {
	type FormEvent,
	type SyntheticEvent,
	useMemo,
	useRef,
	useState,
} from "react";
import { copy, fill } from "../../copy.ts";
import { orderBy } from "../../../common/utils.ts";
import { getJerseyNumberWeightsForPos } from "../../../common/jerseyNumbers.ts";
import fastDeepEqual from "fast-deep-equal";
import type {
	JerseyNumbers,
	JerseyNumberWeights,
} from "../../../common/types/player.ts";
import {
	LEAGUE_DATABASE_VERSION,
	NOT_REAL_POSITIONS,
} from "../../../common/constants.ts";
import { POSITIONS } from "@fne/football";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { downloadFile } from "../../util/downloadFile.ts";
import { confirm } from "../../util/confirm.tsx";
import { ImportFileButton } from "../../components/ImportFileButton.tsx";
import { godModeRequiredMessage } from "./godModeMessage.ts";
import { validateWeights, type WeightedRow } from "./weights.ts";
import { WeightedRowsEditor } from "./WeightedRowsEditor.tsx";
import { ErrorLine } from "./rowParts.tsx";
import {
	Button,
	Checkbox,
	Cluster,
	Dialog,
	Select,
	Stack,
	Text,
	ValueField,
} from "@fne/ui";

type JerseyNumbersState = {
	default: WeightedRow[];

	// undefined means the position uses the default numbers
	positions: Record<string, WeightedRow[] | undefined>;
};

const DEFAULT_KEY = "default";

const T = copy.settings.editors.jersey;
const C = copy.settings.editors.common;

const isNumeric = (name: string) => /^\d+$/.test(name);

// Numerically with "00" before "0", followed by any non-numeric names
const sortJerseyNumberRows = (rows: WeightedRow[], direction: "asc" | "desc") =>
	orderBy(
		rows,
		[
			(row) => (isNumeric(row.name) ? 0 : 1),
			(row) => (isNumeric(row.name) ? Number(row.name) : 0),
			(row) => row.name.length,
			"name",
		],
		[direction, direction, direction === "asc" ? "desc" : "asc", direction],
	);

const weightsToRows = (weights: JerseyNumberWeights) =>
	sortJerseyNumberRows(
		Object.entries(weights).map(([name, frequency]) => ({
			name,
			frequency: String(frequency),
		})),
		"asc",
	);

// Positions players can have, plus any others that have numbers in the setting (like from an imported file)
const getPositions = (jerseyNumbers: JerseyNumbers) => {
	const positions: string[] = POSITIONS.filter(
		(pos) => !NOT_REAL_POSITIONS.has(pos),
	);
	for (const pos of Object.keys(jerseyNumbers.positions ?? {})) {
		if (!positions.includes(pos)) {
			positions.push(pos);
		}
	}
	return positions;
};

// The built-in numbers, which are used when the setting is undefined

const formatState = (
	jerseyNumbers: JerseyNumbers | undefined,
	defaults: JerseyNumbers,
): JerseyNumbersState => {
	const source = jerseyNumbers ?? defaults;

	const positions: JerseyNumbersState["positions"] = {};
	for (const pos of getPositions(source)) {
		const weights = source.positions?.[pos];
		positions[pos] = weights ? weightsToRows(weights) : undefined;
	}

	return {
		default: weightsToRows(source.default),
		positions,
	};
};

const rowsToWeights = (rows: WeightedRow[], description: string) => {
	if (rows.length === 0) {
		throw new Error(fill(T.mustHaveOne, { description }));
	}

	validateWeights(
		rows,
		(row) => row.name,
		fill(T.numberDescription, { description }),
	);

	const weights: JerseyNumberWeights = {};
	for (const row of rows) {
		const name = row.name.trim();
		if (name === "") {
			throw new Error(fill(T.blankNumber, { description }));
		}
		if (Object.hasOwn(weights, name)) {
			throw new Error(fill(T.duplicateNumber, { description, name }));
		}

		weights[name] = helpers.localeParseFloat(row.frequency);
	}
	return weights;
};

const parseAndValidate = (state: JerseyNumbersState): JerseyNumbers => {
	const output: JerseyNumbers = {
		default: rowsToWeights(state.default, T.defaultName),
	};

	const positions: Record<string, JerseyNumberWeights> = {};
	for (const [pos, rows] of Object.entries(state.positions)) {
		if (rows) {
			positions[pos] = rowsToWeights(rows, pos);
		}
	}
	if (Object.keys(positions).length > 0) {
		output.positions = positions;
	}

	return output;
};

// Store undefined rather than a copy of the defaults, so leagues get any future improvements to the defaults
const pruneDefaults = (jerseyNumbers: JerseyNumbers, defaults: JerseyNumbers) =>
	fastDeepEqual(jerseyNumbers, defaults) ? undefined : jerseyNumbers;

const getDefaultRows = (key: string, defaults: JerseyNumbers) => {
	return weightsToRows(
		key === DEFAULT_KEY
			? defaults.default
			: getJerseyNumberWeightsForPos(defaults, key),
	);
};

const AddRangeForm = ({
	onAdd,
}: {
	onAdd: (min: number, max: number) => void;
}) => {
	const [min, setMin] = useState("");
	const [max, setMax] = useState("");

	const minNumber = Number.parseInt(min);
	const maxNumber = Number.parseInt(max);
	const valid =
		!Number.isNaN(minNumber) &&
		!Number.isNaN(maxNumber) &&
		minNumber >= 0 &&
		minNumber <= maxNumber;

	const handleSubmit = (event: FormEvent) => {
		event.preventDefault();

		// Don't submit parent form
		event.stopPropagation();

		if (valid) {
			onAdd(minNumber, maxNumber);
		}
	};

	return (
		<form onSubmit={handleSubmit}>
			<Cluster gap="sm">
				{T.addNumbersFrom}
				<ValueField
					label={T.addNumbersFrom}
					inputMode="numeric"
					value={min}
					onChange={(event) => setMin(event.target.value)}
				/>
				{T.to}
				<ValueField
					label={T.to}
					inputMode="numeric"
					value={max}
					onChange={(event) => setMax(event.target.value)}
				/>
				<Button
					type="submit"
					disabled={!valid}
					reason={copy.settings.unavailable.invalidRange}
				>
					{C.add}
				</Button>
			</Cluster>
		</form>
	);
};

const JerseyNumbersModal = ({
	defaults,
	defaultValue,
	show,
	onChange,
	onHide,
}: {
	defaults: JerseyNumbers;
	defaultValue: JerseyNumbers | undefined;
	show: boolean;
	onChange: (jerseyNumbers: JerseyNumbers | undefined) => void;
	onHide: () => void;
}) => {
	const [state, setStateRaw] = useState(() =>
		formatState(defaultValue, defaults),
	);
	const [dirty, setDirty] = useState(false);
	const lastSavedState = useRef<JerseyNumbersState | undefined>(undefined);
	const [selected, setSelected] = useState(DEFAULT_KEY);
	const [importErrorMessage, setImportErrorMessage] = useState<
		string | undefined
	>();

	const setState = (
		value:
			| JerseyNumbersState
			| ((state: JerseyNumbersState) => JerseyNumbersState),
	) => {
		setStateRaw(value);
		setDirty(true);
	};

	// Only needed for Reset > Default, so don't rebuild it on every keystroke
	const defaultRows = useMemo(
		() => getDefaultRows(selected, defaults),
		[selected, defaults],
	);

	const selectedRows =
		selected === DEFAULT_KEY ? state.default : state.positions[selected];

	// rows undefined means the position uses the default numbers, which is only possible for positions, not the default itself
	const setSelectedRows = (rows: WeightedRow[] | undefined) => {
		setState((state) => {
			if (selected === DEFAULT_KEY) {
				return rows
					? {
							...state,
							default: rows,
						}
					: state;
			}

			return {
				...state,
				positions: {
					...state.positions,
					[selected]: rows,
				},
			};
		});
	};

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
			setStateRaw(
				lastSavedState.current ?? formatState(defaultValue, defaults),
			);
			setDirty(false);
		}

		setImportErrorMessage(undefined);
		onHide();
	};

	// Shows an error and returns undefined if the state is invalid
	const tryParse = () => {
		try {
			return parseAndValidate(state);
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
		}
	};

	const handleSave = (event: SyntheticEvent) => {
		event.preventDefault();

		// Don't submit parent form
		event.stopPropagation();

		const parsed = tryParse();
		if (!parsed) {
			return;
		}

		// Save for next time
		lastSavedState.current = state;
		setDirty(false);

		setImportErrorMessage(undefined);
		onHide();

		onChange(pruneDefaults(parsed, defaults));
	};

	const handleExport = () => {
		const parsed = tryParse();
		if (!parsed) {
			return;
		}

		downloadFile(
			"jerseyNumbers.json",
			JSON.stringify(
				{
					version: LEAGUE_DATABASE_VERSION,
					gameAttributes: { jerseyNumbers: parsed },
				},
				undefined,
				2,
			),
			"application/json",
		);
	};

	const handleImport = async (file: File) => {
		setImportErrorMessage(undefined);

		try {
			const { basicInfo } = await toWorker("leagueFileUpload", "initialCheck", {
				file,
			});

			if (basicInfo.gameAttributes) {
				// Missing jerseyNumbers means the file uses the defaults
				const newState = formatState(
					basicInfo.gameAttributes.jerseyNumbers,
					defaults,
				);
				setState(newState);
				if (
					selected !== DEFAULT_KEY &&
					!Object.hasOwn(newState.positions, selected)
				) {
					setSelected(DEFAULT_KEY);
				}
			} else {
				setImportErrorMessage(C.noSettingsInFile);
			}
		} catch (error) {
			setImportErrorMessage(error.message);
		}
	};

	const handleResetAll = () => {
		setState(formatState(undefined, defaults));
	};

	const addRange = (rows: WeightedRow[], min: number, max: number) => {
		const existing = new Set(rows.map((row) => row.name));
		const newRows: WeightedRow[] = [];
		for (let i = min; i <= max; i++) {
			if (!existing.has(String(i))) {
				newRows.push({ name: String(i), frequency: "1" });
			}
		}
		setSelectedRows(sortJerseyNumberRows([...rows, ...newRows], "asc"));
	};

	return (
		<Dialog
			open={show}
			onClose={handleCancel}
			size="md"
			title={T.title}
			footer={
				<>
					<Button onClick={handleCancel}>{copy.buttons.cancel}</Button>
					<Button variant="primary" onClick={handleSave}>
						{copy.buttons.save}
					</Button>
				</>
			}
		>
			<Stack gap="md">
				<Cluster gap="sm" spread>
					<Select
						aria-label={T.title}
						value={selected}
						onChange={(event) => setSelected(event.target.value)}
					>
						<option value={DEFAULT_KEY}>{T.defaultName}</option>
						{Object.entries(state.positions).map(([pos, rows]) => (
							<option key={pos} value={pos}>
								{rows ? pos : fill(T.positionSameAsDefault, { pos })}
							</option>
						))}
					</Select>
					<Cluster gap="xs">
						<ImportFileButton
							accept=".json,.gz,application/json,application/gzip"
							label={C.importAll}
							withFile={handleImport}
						/>
						<Button onClick={handleExport}>{C.exportAll}</Button>
						<Button onClick={handleResetAll}>{C.resetAll}</Button>
					</Cluster>
				</Cluster>

				{importErrorMessage ? (
					<ErrorLine>{importErrorMessage}</ErrorLine>
				) : null}

				{selected === DEFAULT_KEY ? (
					<Text tone="sub" as="p">
						{T.defaultHelp}
					</Text>
				) : (
					<Checkbox
						label={T.sameAsDefault}
						checked={!selectedRows}
						onChange={() =>
							setSelectedRows(selectedRows ? undefined : [...state.default])
						}
					/>
				)}

				{selectedRows ? (
					<>
						<AddRangeForm
							onAdd={(min, max) => addRange(selectedRows, min, max)}
						/>
						<WeightedRowsEditor
							defaultRows={defaultRows}
							emptyMessage={T.emptyMessage}
							nameLabel={copy.terms.jerseyNumber.label}
							newRowName=""
							rows={selectedRows}
							sortByName={sortJerseyNumberRows}
							onChange={setSelectedRows}
							onSubmit={handleSave}
						/>
					</>
				) : null}
			</Stack>
		</Dialog>
	);
};

export const JerseyNumbersEditor = ({
	defaultValue,
	disabled,
	godModeRequired,
	onChange,
}: {
	defaultValue: JerseyNumbers | undefined;
	disabled: boolean;
	godModeRequired?: "always" | "existingLeagueOnly";
	onChange: (jerseyNumbers: JerseyNumbers | undefined) => void;
}) => {
	const [show, setShow] = useState(false);
	const [defaults, setJerseyNumbers] = useState<JerseyNumbers | undefined>();

	const handleShow = async () => {
		if (!defaults) {
			setJerseyNumbers(
				await toWorker("main", "getDefaultJerseyNumbers", undefined),
			);
		}

		setShow(true);
	};

	const reason = godModeRequiredMessage(godModeRequired);

	return (
		<>
			<Button disabled={disabled} reason={reason} onClick={handleShow}>
				{C.customize}
			</Button>

			{defaults ? (
				<JerseyNumbersModal
					defaults={defaults}
					defaultValue={defaultValue}
					show={show}
					onChange={onChange}
					onHide={() => {
						setShow(false);
					}}
				/>
			) : null}
		</>
	);
};
