import { copy } from "../../copy.ts";
import type { CustomForm, Key } from "./types.ts";
import type { ChangeEvent } from "react";
import { Cluster, Select, Stack, Switch, ValueField } from "@fne/ui";
import RowsEditor from "./RowsEditor.tsx";
import PlayerBioInfo2 from "./PlayerBioInfo.tsx";
import { JerseyNumbersEditor } from "./JerseyNumbersEditor.tsx";
import { GmPortraitSetting } from "./GmPortraitEditor.tsx";
import { godModeRequiredMessage } from "./godModeMessage.ts";

const T = copy.settings.customForms;

const tragicDeathsForm: CustomForm = ({
	disabled,
	handleChangeRaw,
	godModeRequired,
	state,
}) => {
	return (
		<RowsEditor
			defaultValue={state.tragicDeaths}
			disabled={disabled}
			godModeRequired={godModeRequired}
			onChange={handleChangeRaw("tragicDeaths")}
			type="tragicDeaths"
		/>
	);
};

const playerBioInfoForm: CustomForm = ({
	disabled,
	handleChangeRaw,
	godModeRequired,
	state,
}) => {
	return (
		<PlayerBioInfo2
			defaultValue={state.playerBioInfo}
			disabled={disabled}
			godModeRequired={godModeRequired}
			onChange={handleChangeRaw("playerBioInfo")}
			gender={state.gender === "female" ? "female" : "male"}
		/>
	);
};

const jerseyNumbersForm: CustomForm = ({
	disabled,
	handleChangeRaw,
	godModeRequired,
	state,
}) => {
	return (
		<JerseyNumbersEditor
			defaultValue={state.jerseyNumbers}
			disabled={disabled}
			godModeRequired={godModeRequired}
			onChange={handleChangeRaw("jerseyNumbers")}
		/>
	);
};

const gmFaceSeedForm: CustomForm = ({
	disabled,
	godModeRequired,
	handleChangeRaw,
	state,
}) => (
	<GmPortraitSetting
		state={state}
		disabled={disabled}
		reason={godModeRequiredMessage(godModeRequired)}
		onChange={(key, value) => handleChangeRaw(key)(value)}
	/>
);

const stopOnInjuryGamesForm: CustomForm = ({
	disabled,
	handleChange,
	id,
	state,
}) => {
	const checked = state.stopOnInjury === "true";
	return (
		<Cluster gap="sm">
			<Switch
				label={T.stopOnInjuryLabel}
				title={
					checked ? copy.settings.form.enabled : copy.settings.form.disabled
				}
				id={`${id}2`}
				checked={checked}
				disabled={disabled}
				onChange={handleChange("stopOnInjury", "bool")}
			/>
			<ValueField
				label={copy.terms.games.label}
				id={id}
				suffix={copy.terms.games.label}
				inputMode="numeric"
				disabled={!checked || disabled}
				value={state.stopOnInjuryGames}
				onChange={handleChange("stopOnInjuryGames", "int")}
			/>
		</Cluster>
	);
};

const injuriesForm: CustomForm = ({
	disabled,
	handleChangeRaw,
	godModeRequired,
	state,
}) => {
	return (
		<RowsEditor
			defaultValue={state.injuries}
			disabled={disabled}
			godModeRequired={godModeRequired}
			onChange={handleChangeRaw("injuries")}
			type="injuries"
		/>
	);
};

const saveOldBoxScoresForm: CustomForm = ({
	disabled,
	handleChangeRaw,
	id,
	state,
}) => {
	const saveOldBoxScores = state.saveOldBoxScores;

	type NormalKey = Exclude<keyof typeof saveOldBoxScores, "pastSeasons">;

	const commonRows: {
		key: NormalKey;
		title: string;
	}[] = [
		{
			key: "note",
			title: T.notes,
		},
		{
			key: "playoffs",
			title: T.playoffs,
		},
		{
			key: "finals",
			title: T.finals,
		},
		{
			key: "playerFeat",
			title: T.playerFeat,
		},
	];

	const myHandleChange = handleChangeRaw("saveOldBoxScores");

	const handleChangeSelect =
		(key: NormalKey) => (event: ChangeEvent<HTMLSelectElement>) => {
			myHandleChange({
				...saveOldBoxScores,
				[key]: event.target.value === "none" ? undefined : event.target.value,
			});
		};

	const teamChoices = (
		<>
			<option value="your">{T.yourTeam}</option>
			<option value="all">{T.all}</option>
			<option value="none">{T.none}</option>
		</>
	);

	return (
		<Stack gap="xs">
			<Cluster gap="sm">
				{T.past}
				<ValueField
					label={T.seasons}
					suffix={T.seasons}
					disabled={disabled}
					value={saveOldBoxScores.pastSeasons}
					onChange={(event) => {
						myHandleChange({
							...saveOldBoxScores,
							pastSeasons: event.target.value,
						});
					}}
				/>
				<Select
					aria-label={T.past}
					disabled={disabled}
					value={saveOldBoxScores.pastSeasonsType ?? "none"}
					onChange={handleChangeSelect("pastSeasonsType")}
				>
					{teamChoices}
				</Select>
			</Cluster>
			{commonRows.map(({ key, title }) => (
				<Cluster key={key} gap="sm">
					{title}
					<Select
						aria-label={title}
						disabled={disabled}
						value={saveOldBoxScores[key] ?? "none"}
						onChange={handleChangeSelect(key)}
					>
						{teamChoices}
					</Select>
				</Cluster>
			))}
			<Cluster gap="sm">
				{T.allStar}
				<Select
					aria-label={T.allStar}
					disabled={disabled}
					value={saveOldBoxScores.allStar ?? "none"}
					onChange={handleChangeSelect("allStar")}
				>
					<option value="all">{T.all}</option>
					<option value="none">{T.none}</option>
				</Select>
			</Cluster>
		</Stack>
	);
};

export const CUSTOM_FORMS: Readonly<Partial<Record<Key, CustomForm>>> = {
	tragicDeaths: tragicDeathsForm,
	gmFaceSeed: gmFaceSeedForm,
	saveOldBoxScores: saveOldBoxScoresForm,
	stopOnInjuryGames: stopOnInjuryGamesForm,
	injuries: injuriesForm,
	playerBioInfo: playerBioInfoForm,
	jerseyNumbers: jerseyNumbersForm,
};
