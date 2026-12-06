import type { ChangeEvent } from "react";
import {
	ControlRow,
	Select,
	SubSetting,
	SubSettings,
	ValueField,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import type { State } from "./SettingsForm.tsx";
import type { ControlDraft } from "./SettingControl.tsx";

const TEXT = copy.settings.boxScores;

type BoxScores = State["saveOldBoxScores"];
type Choice = "your" | "all";
type RuleKey = "note" | "playoffs" | "finals" | "playerFeat" | "allStar";
type ChoiceKey = RuleKey | "pastSeasonsType";

const NONE = "none";
type Option = Choice | typeof NONE;
const TEAM_CHOICES: readonly Choice[] = ["your", "all"];
const ALL_ONLY: readonly Choice[] = ["all"];

const RULES: readonly { key: RuleKey; choices: readonly Choice[] }[] = [
	{ key: "note", choices: TEAM_CHOICES },
	{ key: "playoffs", choices: TEAM_CHOICES },
	{ key: "finals", choices: TEAM_CHOICES },
	{ key: "playerFeat", choices: TEAM_CHOICES },
	{ key: "allStar", choices: ALL_ONLY },
];

type EditorProps = { draft: ControlDraft; id: string; disabled: boolean };

type ChoiceProps = EditorProps & {
	field: ChoiceKey;
	choices: readonly Choice[];
};

const useBoxScores = (draft: ControlDraft) => {
	const value = draft.state.saveOldBoxScores;
	const update = draft.handleChangeRaw("saveOldBoxScores");
	return {
		value,
		set: (patch: Partial<BoxScores>) => update({ ...value, ...patch }),
	};
};

const ChoiceSelect = ({ draft, id, disabled, field, choices }: ChoiceProps) => {
	const boxScores = useBoxScores(draft);
	const options: readonly Option[] = [...choices, NONE];
	// Anything outside this rule's choices, "none" included, clears the rule
	const onChange = (event: ChangeEvent<HTMLSelectElement>) => {
		const picked = choices.find((choice) => choice === event.target.value);
		boxScores.set({ [field]: picked });
	};
	return (
		<Select
			id={id}
			disabled={disabled}
			value={boxScores.value[field] ?? NONE}
			onChange={onChange}
		>
			{options.map((option) => (
				<option key={option} value={option}>
					{TEXT.choices[option]}
				</option>
			))}
		</Select>
	);
};

const SeasonsField = ({ draft, disabled }: Omit<EditorProps, "id">) => {
	const boxScores = useBoxScores(draft);
	return (
		<ValueField
			label={TEXT.seasons}
			suffix={TEXT.seasons}
			inputMode="numeric"
			disabled={disabled}
			value={boxScores.value.pastSeasons}
			onChange={(event) => boxScores.set({ pastSeasons: event.target.value })}
		/>
	);
};

// Which old box scores survive the end of a season: every game from the last few seasons, plus the games that meet any rule below
export const BoxScoresEditor = (props: EditorProps) => {
	const recentId = `${props.id}-recent`;
	return (
		<SubSettings>
			<SubSetting htmlFor={recentId} label={TEXT.recent}>
				<ControlRow>
					<SeasonsField draft={props.draft} disabled={props.disabled} />
					<ChoiceSelect
						{...props}
						id={recentId}
						field="pastSeasonsType"
						choices={TEAM_CHOICES}
					/>
				</ControlRow>
			</SubSetting>
			{RULES.map((rule) => (
				<SubSetting
					key={rule.key}
					htmlFor={`${props.id}-${rule.key}`}
					label={TEXT[rule.key]}
				>
					<ChoiceSelect
						{...props}
						id={`${props.id}-${rule.key}`}
						field={rule.key}
						choices={rule.choices}
					/>
				</SubSetting>
			))}
		</SubSettings>
	);
};
