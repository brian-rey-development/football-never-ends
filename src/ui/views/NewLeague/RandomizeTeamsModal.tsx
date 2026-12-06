import { copy, fill } from "../../copy.ts";
import { richInline } from "../../util/richText.tsx";
import { useState } from "react";
import { HelpPopover } from "../../components/HelpPopover.tsx";
import {
	realContinents,
	type Continent,
} from "../../../common/geographicCoordinates.ts";
import ReactSelect from "react-select";
import { showNotification } from "../../util/showNotification.ts";
import type { PopulationFactor } from "../../../common/newLeagueTypes.ts";
import {
	Button,
	Cluster,
	Dialog,
	FieldGroup,
	FormField,
	FormGrid,
	Select,
	Stack,
	TextButton,
	TextField,
} from "@fne/ui";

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

	return (
		<Dialog
			open={show}
			onClose={onCancel}
			size="sm"
			title={copy.randomizeTeams.title}
			footer={
				<>
					<Button disabled={randomizing} onClick={onCancel}>
						{copy.buttons.cancel}
					</Button>
					<Button variant="primary" disabled={randomizing} onClick={onSubmit}>
						{randomizing
							? copy.randomizeTeams.randomizing
							: copy.randomizeTeams.randomize}
					</Button>
				</>
			}
		>
			<form onSubmit={onSubmit}>
				<Stack gap="md">
					<FormField
						label={
							<>
								{copy.randomizeTeams.confsDivs}
								<HelpPopover>
									<p>{copy.randomizeTeams.helpKeep}</p>
									<p>{richInline(copy.randomizeTeams.helpGenerate)}</p>
								</HelpPopover>
							</>
						}
						htmlFor="randomize-confs-divs"
					>
						<Select
							id="randomize-confs-divs"
							onChange={(event) => {
								setNewConfsDivs(event.target.value === "new");
							}}
							value={newConfsDivs ? "new" : "keep"}
						>
							<option value="keep">{copy.randomizeTeams.keep}</option>
							<option value="new">{copy.randomizeTeams.generate}</option>
						</Select>
					</FormField>

					{newConfsDivs ? (
						<FormGrid columns={3}>
							{newConfsDivsFields.map(({ key, label }) => (
								<FormField
									key={key}
									label={label}
									htmlFor={`randomize-confs-divs-${key}`}
								>
									<TextField
										id={`randomize-confs-divs-${key}`}
										label={label}
										inputMode="numeric"
										value={newConfsDivsNums[key]}
										onChange={(value) =>
											setNewConfsDivsNums((prev) => ({ ...prev, [key]: value }))
										}
									/>
								</FormField>
							))}
						</FormGrid>
					) : null}

					<FormField
						label={
							<>
								{copy.randomizeTeams.byPopulation}
								<HelpPopover>
									{populationFactorOptions.map((option) => (
										<p key={option.key}>
											<b>{option.label}:</b> {option.description}
										</p>
									))}
								</HelpPopover>
							</>
						}
						htmlFor="randomize-teams-population"
					>
						<Select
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
							{populationFactorOptions.map((option) => (
								<option key={option.key} value={option.key}>
									{option.label}
								</option>
							))}
						</Select>
					</FormField>

					<FieldGroup label={copy.randomizeTeams.continents}>
						<Cluster gap="sm" spread>
							<TextButton onClick={() => setContinents(realContinents)}>
								{copy.randomizeTeams.selectAll}
							</TextButton>
						</Cluster>
						<ReactSelect
							classNamePrefix="dark-select"
							// Close menu on select of the last available item
							closeMenuOnSelect={
								continents.length === realContinents.length - 1
							}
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
					</FieldGroup>
				</Stack>
			</form>
		</Dialog>
	);
};

export default RandomizeTeamsModal;
