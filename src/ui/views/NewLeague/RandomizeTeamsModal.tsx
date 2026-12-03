import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { useState } from "react";
import { HelpPopover } from "../../components/HelpPopover.tsx";
import {
	realContinents,
	type Continent,
} from "../../../common/geographicCoordinates.ts";
import Select from "react-select";
import { ActionButton } from "../../components/ActionButton.tsx";
import { showNotification } from "../../util/showNotification.ts";
import type { PopulationFactor } from "../../../common/newLeagueTypes.ts";
import { Dialog } from "@fne/ui";

const newConfsDivsFields: {
	key: "confs" | "divs" | "teams";
	label: string;
}[] = [
	{
		key: "confs",
		label: copy.randomizeTeams.confs,
	},
	{
		key: "divs",
		label: copy.randomizeTeams.divs,
	},
	{
		key: "teams",
		label: copy.randomizeTeams.teams,
	},
];

const RandomizeTeamsModal = ({
	onCancel,
	onRandomize,
	show,
}: {
	onCancel: () => void;
	onRandomize: (arg: {
		populationFactor: PopulationFactor;
		continents: ReadonlyArray<Continent>;
		newConfDivNums: Record<"confs" | "divs" | "teams", number> | undefined;
	}) => Promise<void>;
	show: boolean;
}) => {
	const [randomizing, setRandomizing] = useState(false);
	const [newConfsDivs, setNewConfsDivs] = useState(false);
	const [newConfsDivsNums, setNewConfsDivsNums] = useState({
		confs: "2",
		divs: "3",
		teams: "5",
	});
	const [populationFactor, setPopulationFactor] =
		useState<PopulationFactor>("random");
	const [continents, setContinents] =
		useState<ReadonlyArray<Continent>>(realContinents);

	const onSubmit = async () => {
		setRandomizing(true);

		try {
			let actualNewConfDivNums;
			if (newConfsDivs) {
				actualNewConfDivNums = {
					confs: Number.parseInt(newConfsDivsNums.confs),
					divs: Number.parseInt(newConfsDivsNums.divs),
					teams: Number.parseInt(newConfsDivsNums.teams),
				};

				for (const { key, label } of newConfsDivsFields) {
					if (
						actualNewConfDivNums[key] < 1 ||
						Number.isNaN(actualNewConfDivNums[key])
					) {
						throw new Error(fill(copy.randomizeTeams.invalidValue, { label }));
					}
				}
			}

			await onRandomize({
				populationFactor,
				continents,
				newConfDivNums: actualNewConfDivNums,
			});
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
			});
		}

		setRandomizing(false);
	};

	const populationFactorOptions: {
		key: PopulationFactor;
		label: string;
		description: string;
	}[] = [
		{
			key: "random",
			label: copy.randomizeTeams.population.random.label,
			description: copy.randomizeTeams.population.random.description,
		},
		{
			key: "randomWeighted",
			label: copy.randomizeTeams.population.randomWeighted.label,
			description: copy.randomizeTeams.population.randomWeighted.description,
		},
		{
			key: "smallest",
			label: copy.randomizeTeams.population.smallest.label,
			description: copy.randomizeTeams.population.smallest.description,
		},
		{
			key: "largest",
			label: copy.randomizeTeams.population.largest.label,
			description: copy.randomizeTeams.population.largest.description,
		},
	];

	const maxWidth = 250;

	return (
		<Dialog
			open={show}
			onClose={onCancel}
			size="sm"
			title={copy.randomizeTeams.title}
			footer={
				<>
					<button
						className="btn btn-secondary"
						disabled={randomizing}
						onClick={onCancel}
					>
						{copy.buttons.cancel}
					</button>
					<ActionButton
						maintainWidth={false}
						onClick={onSubmit}
						processing={randomizing}
						processingText={copy.randomizeTeams.randomizing}
						variant="primary"
					>
						{copy.randomizeTeams.randomize}
					</ActionButton>
				</>
			}
		>
			<form onSubmit={onSubmit}>
				<div className="mb-3">
					<div style={{ maxWidth }}>
						<label className="form-label" htmlFor="randomize-confs-divs">
							{copy.randomizeTeams.confsDivs}
						</label>
						<HelpPopover className="ms-1">
							<p>{copy.randomizeTeams.helpKeep}</p>
							<p>{richInline(copy.randomizeTeams.helpGenerate)}</p>
						</HelpPopover>
						<select
							className="form-select"
							id="randomize-confs-divs"
							onChange={(event) => {
								setNewConfsDivs(event.target.value === "new");
							}}
							value={newConfsDivs ? "new" : "keep"}
						>
							<option value="keep">{copy.randomizeTeams.keep}</option>
							<option value="new">{copy.randomizeTeams.generate}</option>
						</select>
					</div>

					{newConfsDivs ? (
						<div className="mt-3 row">
							{newConfsDivsFields.map(({ key, label }) => {
								return (
									<div key={key} className="col">
										<label
											htmlFor={`randomize-confs-divs-${key}`}
											className="form-label"
										>
											{label}
										</label>
										<input
											type="number"
											className="form-control"
											id={`randomize-confs-divs-${key}`}
											min={1}
											step={1}
											value={newConfsDivsNums[key]}
											onChange={(event) => {
												setNewConfsDivsNums((prev) => {
													return {
														...prev,
														[key]: event.target.value,
													};
												});
											}}
										></input>
									</div>
								);
							})}
						</div>
					) : null}
				</div>

				<div className="mb-3" style={{ maxWidth }}>
					<label className="form-label" htmlFor="randomize-teams-population">
						{copy.randomizeTeams.byPopulation}
					</label>
					<HelpPopover className="ms-1">
						{populationFactorOptions.map((option) => {
							return (
								<p key={option.key}>
									<b>{option.label}:</b> {option.description}
								</p>
							);
						})}
					</HelpPopover>
					<select
						className="form-select"
						id="randomize-teams-population"
						onChange={(event) => {
							const factor = populationFactorOptions.find(
								(option) => option.key === event.target.value,
							);
							if (factor) {
								setPopulationFactor(factor.key);
							}
						}}
						value={populationFactor}
					>
						{populationFactorOptions.map((option) => {
							return (
								<option key={option.key} value={option.key}>
									{option.label}
								</option>
							);
						})}
					</select>
				</div>
				<div className="mb-1 d-flex">
					<div>{copy.randomizeTeams.continents}</div>
					<button
						className="btn btn-secondary btn-xs ms-auto"
						onClick={() => {
							setContinents(realContinents);
						}}
						type="button"
					>
						{copy.randomizeTeams.selectAll}
					</button>
				</div>
				<Select
					classNamePrefix="dark-select"
					// Close menu on select of the last available item
					closeMenuOnSelect={continents.length === realContinents.length - 1}
					options={realContinents.map((continent) => ({
						continent,
					}))}
					value={continents.map((continent) => ({
						continent,
					}))}
					getOptionLabel={(x) => x.continent}
					getOptionValue={(x) => x.continent}
					isMulti
					onChange={(newValue) => {
						setContinents(newValue.map((x) => x.continent));
					}}
				/>
			</form>
		</Dialog>
	);
};

export default RandomizeTeamsModal;
