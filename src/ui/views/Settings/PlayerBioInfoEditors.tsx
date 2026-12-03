import { type ChangeEvent, useRef, useState } from "react";
import { DialogFooter } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import { showNotification } from "../../util/showNotification.ts";
import clsx from "clsx";
import type { PlayerBioInfoState } from "./playerBioInfoState.ts";
import {
	getPercentages,
	isInvalidWeight,
	PERCENTAGE_HEADER,
	PercentageText,
	validateWeights,
	WeightedRowsEditor,
} from "./WeightedRowsEditor.tsx";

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

	const handleChange =
		(field: "frequency", i: number) =>
		(event: ChangeEvent<HTMLInputElement>) => {
			setRowsEdited((rows) =>
				rows.map((row, j) => {
					if (i !== j) {
						return row;
					}

					return {
						...row,
						[field]: event.target.value,
					};
				}),
			);
		};

	return (
		<>
			<div>
				{defaults ? (
					<p className="alert alert-warning">{T.defaultRacesWarning}</p>
				) : null}

				<form
					onSubmit={handleSave}
					style={{
						maxWidth: 270,
					}}
				>
					<input type="submit" className="d-none" />
					<div className="row g-2 fw-bold">
						<div className="col-4">{T.race}</div>
						<div className="col-4">{C.weight}</div>
						<div className="col-4 text-end">{PERCENTAGE_HEADER}</div>
					</div>
					{rowsEdited.map((rows, i) => (
						<div key={rows.race} className="row g-2 align-items-center mt-0">
							<div className="col-4">
								{RACE_NAMES[rows.race] ??
									helpers.upperCaseFirstLetter(rows.race)}
							</div>
							<div className="col-4">
								<input
									type="text"
									className={clsx("form-control", {
										"is-invalid": isInvalidWeight(
											helpers.localeParseFloat(rows.frequency),
										),
									})}
									value={rows.frequency}
									onChange={handleChange("frequency", i)}
								/>
							</div>
							<div className="col-4">
								<PercentageText value={percentages[i]!} />
							</div>
						</div>
					))}
				</form>
			</div>
			<DialogFooter>
				<button className="btn btn-secondary" onClick={handleCancel}>
					{copy.buttons.cancel}
				</button>
				<button className="btn btn-primary" onClick={handleSave}>
					{T.saveRaces}
				</button>
			</DialogFooter>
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
			<div>
				<form onSubmit={handleSave}>
					<div className="mb-3">
						<label className="form-label" htmlFor="fractionSkipCollege">
							{T.fractionSkipCollege}
						</label>
						<input
							type="text"
							className={clsx("form-control", {
								"is-invalid": isInvalidFraction,
							})}
							style={{ maxWidth: 100 }}
							id="fractionSkipCollege"
							value={fractionSkipCollegeEdited}
							onChange={(event) => {
								setFractionSkipCollegeEdited(event.target.value);
							}}
						/>
						{isInvalidFraction ? (
							<span className="form-text text-danger">
								{defaults ? T.fractionErrorDefaults : T.fractionErrorBlank}
							</span>
						) : (
							<span className="form-text text-body-secondary">
								{defaults
									? T.fractionHelpDefaults
									: fill(T.fractionHelpBlank, {
											value: defaultFractionSkipCollege,
										})}
							</span>
						)}
					</div>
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
			</div>
			<DialogFooter>
				<button className="btn btn-secondary" onClick={handleCancel}>
					{copy.buttons.cancel}
				</button>
				<button className="btn btn-primary" onClick={handleSave}>
					{T.saveColleges}
				</button>
			</DialogFooter>
		</>
	);
};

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
			<div>
				<ul className="nav nav-tabs mb-3">
					{(["first", "last"] as const).map((type) => (
						<li key={type} className="nav-item">
							<button
								type="button"
								className={clsx("nav-link", {
									active: type === firstOrLast,
								})}
								aria-current={type === firstOrLast ? true : undefined}
								onClick={() => {
									setFirstOrLast(type);
								}}
							>
								{T.nameTabs[type]}
							</button>
						</li>
					))}
				</ul>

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
			</div>
			<DialogFooter>
				<button className="btn btn-secondary" onClick={handleCancel}>
					{copy.buttons.cancel}
				</button>
				<button
					className="btn btn-primary"
					onClick={handleSave}
					disabled={rowsEdited[firstOrLast].length === 0}
				>
					{T.saveNames}
				</button>
			</DialogFooter>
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
			<div>
				<form onSubmit={handleSave}>
					<div className="mb-3">
						<label className="form-label" htmlFor="playerBioInfoFlag">
							{T.flagUrl}
						</label>
						<input
							type="text"
							className="form-control"
							id="playerBioInfoFlag"
							value={flagEdited}
							onChange={(event) => {
								setFlagEdited(event.target.value);
							}}
						/>
						<span className="form-text text-body-secondary">{T.flagHelp}</span>
					</div>
				</form>
			</div>
			<DialogFooter>
				<button className="btn btn-secondary" onClick={handleCancel}>
					{copy.buttons.cancel}
				</button>
				<button className="btn btn-primary" onClick={handleSave}>
					{T.saveFlag}
				</button>
			</DialogFooter>
		</>
	);
};
