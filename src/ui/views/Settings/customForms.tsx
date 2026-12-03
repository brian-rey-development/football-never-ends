import { copy } from "../../copy.ts";
import type { CustomForm, Key } from "./types.ts";
import type { ChangeEvent } from "react";
import RowsEditor from "./RowsEditor.tsx";
import PlayerBioInfo2 from "./PlayerBioInfo.tsx";
import { JerseyNumbersEditor } from "./JerseyNumbersEditor.tsx";
import { GmPortraitSetting } from "./GmPortraitEditor.tsx";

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

const gmFaceSeedForm: CustomForm = ({ disabled, handleChangeRaw, state }) => (
	<GmPortraitSetting
		state={state}
		disabled={disabled}
		onChange={(key, value) => handleChangeRaw(key)(value)}
	/>
);

const stopOnInjuryGamesForm: CustomForm = ({
	disabled,
	handleChange,
	id,
	inputStyle,
	state,
}) => {
	const key2 = "stopOnInjury";
	const checked = state[key2] === "true";
	return (
		<div style={inputStyle} className="d-flex align-items-center">
			<div
				className="form-check form-switch"
				title={
					checked ? copy.settings.form.enabled : copy.settings.form.disabled
				}
			>
				<input
					type="checkbox"
					className="form-check-input"
					checked={checked}
					disabled={disabled}
					onChange={handleChange("stopOnInjury", "bool")}
					id={id + "2"}
					value={state[key2]}
					aria-label={T.stopOnInjuryLabel}
				/>
			</div>
			<div className="input-group">
				<input
					id={id}
					disabled={!checked || disabled}
					className="form-control"
					type="text"
					onChange={handleChange("stopOnInjuryGames", "int")}
					value={state.stopOnInjuryGames}
					inputMode="numeric"
				/>
				<div className="input-group-text">{copy.terms.games.label}</div>
			</div>
		</div>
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

	const SELECT_WIDTH = 80;

	const myHandleChange = handleChangeRaw("saveOldBoxScores");

	const handleChangeSelect =
		(key: NormalKey) => (event: ChangeEvent<HTMLSelectElement>) => {
			myHandleChange({
				...saveOldBoxScores,
				[key]: event.target.value === "none" ? undefined : event.target.value,
			});
		};

	return (
		<div className="d-flex flex-column gap-1">
			<div className="d-flex align-items-center justify-content-end gap-2">
				<div>
					{T.past}{" "}
					<input
						disabled={disabled}
						type="text"
						className="form-control form-control-sm d-inline-block"
						value={saveOldBoxScores.pastSeasons}
						style={{ width: 35 }}
						onChange={(event) => {
							myHandleChange({
								...saveOldBoxScores,
								pastSeasons: event.target.value,
							});
						}}
					/>{" "}
					{T.seasons}
				</div>
				<select
					disabled={disabled}
					className="form-select form-select-sm"
					value={saveOldBoxScores.pastSeasonsType ?? "none"}
					style={{ width: SELECT_WIDTH }}
					onChange={handleChangeSelect("pastSeasonsType")}
				>
					<option value="your">{T.yourTeam}</option>
					<option value="all">{T.all}</option>
					<option value="none">{T.none}</option>
				</select>
			</div>
			{commonRows.map(({ key, title }) => {
				return (
					<div
						key={key}
						className="d-flex align-items-center justify-content-end gap-2"
					>
						<div>{title}</div>
						<select
							disabled={disabled}
							className="form-select form-select-sm"
							value={saveOldBoxScores[key] ?? "none"}
							style={{ width: SELECT_WIDTH }}
							onChange={handleChangeSelect(key)}
						>
							<option value="your">{T.yourTeam}</option>
							<option value="all">{T.all}</option>
							<option value="none">{T.none}</option>
						</select>
					</div>
				);
			})}
			<div className="d-flex align-items-center justify-content-end gap-2">
				<div>{T.allStar}</div>
				<select
					disabled={disabled}
					className="form-select form-select-sm"
					value={saveOldBoxScores.allStar ?? "none"}
					style={{ width: SELECT_WIDTH }}
					onChange={handleChangeSelect("allStar")}
				>
					<option value="all">{T.all}</option>
					<option value="none">{T.none}</option>
				</select>
			</div>
		</div>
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
