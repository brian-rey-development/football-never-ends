import { useRef, useState } from "react";
import {
	FormField,
	FormTable,
	Stack,
	Table,
	Tabs,
	Text,
	TextField,
	ValueField,
	type Column,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import type { PlayerBioInfoState } from "./playerBioInfoState.ts";
import { getPercentages, validateWeights } from "./weights.ts";
import { WeightedRowsEditor } from "./WeightedRowsEditor.tsx";
import { PageFooter, WeightField } from "./rowParts.tsx";

const T = copy.settings.editors.bio;
const C = copy.settings.editors.common;

const RACE_NAMES: Record<string, string | undefined> = T.raceNames;

type RaceRow = PlayerBioInfoState["countries"][number]["races"][number];

const parseAndValidateRaces = (races: RaceRow[]) => {
	const VALID_RACES = new Set(["asian", "black", "brown", "white"]);

	for (const row of races) {
		if (!VALID_RACES.has(row.race)) {
			throw new Error(fill(T.invalidRace, { race: row.race }));
		}
	}

	validateWeights(races, (row) => row.race, T.raceDescription);
};

type RaceItem = {
	index: number;
	row: RaceRow;
	percentage: string | undefined;
};

const raceColumns = (
	edit: (index: number, frequency: string) => void,
): Column<RaceItem>[] => [
	{
		key: "race",
		label: T.race,
		align: "left",
		fill: true,
		cell: ({ row }) =>
			RACE_NAMES[row.race] ?? helpers.upperCaseFirstLetter(row.race),
	},
	{
		key: "weight",
		label: C.weight,
		cell: ({ index, row }) => (
			<WeightField
				value={row.frequency}
				onChange={(frequency) => edit(index, frequency)}
			/>
		),
	},
	{
		key: "probability",
		label: C.probability,
		cell: ({ percentage }) => percentage,
	},
];

export const RacesEditor = ({
	defaults,
	rows,
	onCancel,
	onSave,
}: {
	defaults: boolean;
	rows: RaceRow[];
	onCancel: () => void;
	onSave: (races: RaceRow[]) => void;
}) => {
	const [rowsEdited, setRowsEdited] = useState([...rows]);
	const lastSavedState = useRef<RaceRow[] | undefined>(undefined);

	const percentages = getPercentages(rowsEdited.map((row) => row.frequency));

	const handleCancel = () => {
		// Reset for next time
		setRowsEdited(lastSavedState.current ?? [...rows]);

		onCancel();
	};

	const handleSave = (event: {
		preventDefault: () => void;
		stopPropagation: () => void;
	}) => {
		event.preventDefault();

		// Don't submit parent form
		event.stopPropagation();

		try {
			parseAndValidateRaces(rowsEdited);
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
			return;
		}

		// Save for next time
		lastSavedState.current = rowsEdited;

		onSave(rowsEdited);
	};

	const edit = (index: number, frequency: string) => {
		setRowsEdited((rows) =>
			rows.map((row, j) => (index === j ? { ...row, frequency } : row)),
		);
	};

	const items = rowsEdited.map((row, index) => ({
		index,
		row,
		percentage: percentages[index],
	}));

	return (
		<>
			<Stack gap="sm">
				{defaults ? (
					<Text tone="alert" as="p">
						{T.defaultRacesWarning}
					</Text>
				) : null}

				<form onSubmit={handleSave}>
					<input type="submit" hidden />
					<FormTable>
						<Table
							dense
							rows={items}
							rowKey={(item) => item.row.race}
							columns={raceColumns(edit)}
						/>
					</FormTable>
				</form>
			</Stack>
			<PageFooter
				onCancel={handleCancel}
				onSave={handleSave}
				saveLabel={T.saveRaces}
			/>
		</>
	);
};

type CollegeRow = PlayerBioInfoState["countries"][number]["colleges"][number];

const isInvalidFractionSkipCollege = (
	fractionSkipCollege: string,
	defaults: boolean,
) => {
	if (!defaults && fractionSkipCollege === "") {
		// Can be empty string if not default
		return false;
	}
	const number = helpers.localeParseFloat(fractionSkipCollege);
	return Number.isNaN(number) || number < 0 || number > 1;
};

const parseAndValidateColleges = (
	colleges: CollegeRow[],
	fractionSkipCollege: string,
	defaults: boolean,
) => {
	validateWeights(colleges, (row) => row.name, T.collegeDescription);

	if (isInvalidFractionSkipCollege(fractionSkipCollege, defaults)) {
		throw new Error(
			fill(T.invalidFractionSkipCollege, { value: fractionSkipCollege }),
		);
	}
};

export const CollegesEditor = ({
	defaultRows,
	defaults,
	rows,
	onCancel,
	onSave,

	defaultFractionSkipCollege,
	fractionSkipCollege,
	onSaveFractionSkipCollege,
}: {
	defaultRows: CollegeRow[];
	defaults: boolean;
	rows: CollegeRow[];
	onCancel: () => void;
	onSave: (rows: CollegeRow[]) => void;

	defaultFractionSkipCollege: string;
	fractionSkipCollege: string;
	onSaveFractionSkipCollege: (value: string) => void;
}) => {
	const [rowsEdited, setRowsEdited] = useState([...rows]);
	const lastSavedState = useRef<
		| undefined
		| {
				rowsEdited: CollegeRow[];
				fractionSkipCollegeEdited: string;
		  }
	>(undefined);

	const [fractionSkipCollegeEdited, setFractionSkipCollegeEdited] =
		useState(fractionSkipCollege);

	const handleCancel = () => {
		// Reset for next time
		setRowsEdited(lastSavedState.current?.rowsEdited ?? [...rows]);
		setFractionSkipCollegeEdited(
			lastSavedState.current?.fractionSkipCollegeEdited ?? fractionSkipCollege,
		);

		onCancel();
	};

	const handleSave = (event: {
		preventDefault: () => void;
		stopPropagation: () => void;
	}) => {
		event.preventDefault();

		// Don't submit parent form
		event.stopPropagation();

		try {
			parseAndValidateColleges(rowsEdited, fractionSkipCollegeEdited, defaults);
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
			return;
		}

		// Save for next time
		lastSavedState.current = {
			rowsEdited,
			fractionSkipCollegeEdited,
		};

		onSaveFractionSkipCollege(fractionSkipCollegeEdited);
		onSave(rowsEdited);
	};

	const isInvalidFraction = isInvalidFractionSkipCollege(
		fractionSkipCollegeEdited,
		defaults,
	);

	return (
		<>
			<Stack gap="md">
				<form onSubmit={handleSave}>
					<FormField
						label={T.fractionSkipCollege}
						htmlFor="fractionSkipCollege"
						hint={
							isInvalidFraction ? (
								<Text tone="worse">
									{defaults ? T.fractionErrorDefaults : T.fractionErrorBlank}
								</Text>
							) : defaults ? (
								T.fractionHelpDefaults
							) : (
								fill(T.fractionHelpBlank, {
									value: defaultFractionSkipCollege,
								})
							)
						}
					>
						<ValueField
							label={T.fractionSkipCollege}
							id="fractionSkipCollege"
							inputMode="decimal"
							value={fractionSkipCollegeEdited}
							aria-invalid={isInvalidFraction}
							onChange={(event) => {
								setFractionSkipCollegeEdited(event.target.value);
							}}
						/>
					</FormField>
				</form>

				<WeightedRowsEditor
					defaultRows={defaultRows}
					nameLabel={T.college}
					newRowName={T.college}
					rows={rowsEdited}
					sortStorageKey="colleges"
					onChange={setRowsEdited}
					onSubmit={handleSave}
				/>
			</Stack>
			<PageFooter
				onCancel={handleCancel}
				onSave={handleSave}
				saveLabel={T.saveColleges}
			/>
		</>
	);
};

const NAME_TABS = ["first", "last"] as const;

type NameRows = PlayerBioInfoState["countries"][number]["names"];

const parseAndValidateNames = (names: NameRows) => {
	for (const key of ["first", "last"] as const) {
		if (names[key].length === 0) {
			throw new Error(
				key === "first" ? T.mustDefineFirstName : T.mustDefineLastName,
			);
		}

		validateWeights(
			names[key],
			(row) => row.name,
			key === "first" ? T.firstNameDescription : T.lastNameDescription,
		);
	}
};

export const NamesEditor = ({
	defaultRows,
	rows,
	onCancel,
	onSave,
}: {
	defaultRows: NameRows | undefined;
	rows: NameRows;
	onCancel: () => void;
	onSave: (rows: NameRows) => void;
}) => {
	const [rowsEdited, setRowsEdited] = useState({ ...rows });
	const lastSavedState = useRef<undefined | NameRows>(undefined);
	const [firstOrLast, setFirstOrLast] = useState<"first" | "last">("first");

	const handleCancel = () => {
		// Reset for next time
		setRowsEdited(lastSavedState.current ?? { ...rows });

		onCancel();
	};

	const handleSave = (event: {
		preventDefault: () => void;
		stopPropagation: () => void;
	}) => {
		event.preventDefault();

		// Don't submit parent form
		event.stopPropagation();

		try {
			parseAndValidateNames(rowsEdited);
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
			return;
		}

		// Save for next time
		lastSavedState.current = rowsEdited;

		onSave(rowsEdited);
	};

	return (
		<>
			<Stack gap="md">
				<Tabs
					label={T.nameTabsLabel}
					items={NAME_TABS.map((id) => ({ id, label: T.nameTabs[id] }))}
					value={firstOrLast}
					onChange={setFirstOrLast}
				/>

				<WeightedRowsEditor
					defaultRows={defaultRows?.[firstOrLast]}
					emptyMessage={
						firstOrLast === "first"
							? T.mustDefineFirstName
							: T.mustDefineLastName
					}
					nameLabel={C.name}
					newRowName={C.name}
					rows={rowsEdited[firstOrLast]}
					sortStorageKey="names"
					onChange={(rowsNew) => {
						setRowsEdited((rows) => ({
							...rows,
							[firstOrLast]: rowsNew,
						}));
					}}
					onSubmit={handleSave}
				/>
			</Stack>
			<PageFooter
				onCancel={handleCancel}
				onSave={handleSave}
				saveLabel={T.saveNames}
				disabled={rowsEdited[firstOrLast].length === 0}
			/>
		</>
	);
};

export const FlagEditor = ({
	flag,
	onCancel,
	onSave,
}: {
	flag: string | undefined;
	onCancel: () => void;
	onSave: (flag: string | undefined) => void;
}) => {
	const initialFlag = flag ?? "";
	const [flagEdited, setFlagEdited] = useState(initialFlag);
	const lastSavedState = useRef<undefined | string>(undefined);

	const handleCancel = () => {
		// Reset for next time
		setFlagEdited(lastSavedState.current ?? initialFlag);

		onCancel();
	};

	const handleSave = (event: {
		preventDefault: () => void;
		stopPropagation: () => void;
	}) => {
		event.preventDefault();

		// Don't submit parent form
		event.stopPropagation();

		// Save for next time
		lastSavedState.current = flagEdited;

		onSave(flagEdited === "" ? undefined : flagEdited);
	};

	return (
		<>
			<form onSubmit={handleSave}>
				<FormField
					label={T.flagUrl}
					htmlFor="playerBioInfoFlag"
					hint={T.flagHelp}
				>
					<TextField
						label={T.flagUrl}
						id="playerBioInfoFlag"
						value={flagEdited}
						onChange={setFlagEdited}
					/>
				</FormField>
			</form>
			<PageFooter
				onCancel={handleCancel}
				onSave={handleSave}
				saveLabel={T.saveFlag}
			/>
		</>
	);
};
