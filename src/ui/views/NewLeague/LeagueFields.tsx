import type { Dispatch } from "react";
import {
	Cluster,
	FieldGroup,
	FieldRow,
	FormField,
	NumberField,
	Segmented,
	Stack,
	Text,
	TextField,
} from "@fne/ui";
import { copy } from "../../copy.ts";
import { DIFFICULTY } from "../../../common/constants.ts";
import type { Action } from "./newLeagueReducer.ts";

const FIRST_SEASON = 1920;
const LAST_SEASON = 2200;

export const NameAndSeason = ({
	name,
	dispatch,
	startingSeason,
	setStartingSeason,
}: {
	name: string;
	dispatch: Dispatch<Action>;
	startingSeason: string | undefined;
	setStartingSeason: (startingSeason: string) => void;
}) => (
	<FieldRow>
		<FormField label={copy.newLeague.leagueName} htmlFor="new-league-name">
			<TextField
				id="new-league-name"
				label={copy.newLeague.leagueName}
				value={name}
				onChange={(value) => dispatch({ type: "setName", name: value })}
			/>
		</FormField>
		{startingSeason === undefined ? null : (
			<FormField label={copy.terms.season.label}>
				<NumberField
					label={copy.terms.season.label}
					value={startingSeason}
					onChange={setStartingSeason}
					min={FIRST_SEASON}
					max={LAST_SEASON}
				/>
			</FormField>
		)}
	</FieldRow>
);

type Level = keyof typeof DIFFICULTY;

const LEVELS: Level[] = ["Easy", "Normal", "Hard", "Insane"];

const LEVEL_LINE: Record<Level, string> = {
	Easy: copy.newLeague.difficultyLevels.easy,
	Normal: copy.newLeague.difficultyLevels.normal,
	Hard: copy.newLeague.difficultyLevels.hard,
	Insane: copy.newLeague.difficultyLevels.insane,
};

// A league file can set a difficulty between the named levels, so then no segment is pressed and the line says where it came from
const levelOf = (difficulty: number) =>
	LEVELS.find((level) => DIFFICULTY[level] === difficulty);

export const DifficultyField = ({
	difficulty,
	dispatch,
}: {
	difficulty: number;
	dispatch: Dispatch<Action>;
}) => {
	const level = levelOf(difficulty);
	return (
		<FieldGroup label={copy.newLeague.difficulty}>
			<Stack gap="sm">
				<Cluster>
					<Segmented<Level | "custom">
						label={copy.newLeague.difficulty}
						items={LEVELS.map((id) => ({ id, label: id }))}
						value={level ?? "custom"}
						onChange={(id) =>
							id === "custom"
								? undefined
								: dispatch({
										type: "setDifficulty",
										difficulty: String(DIFFICULTY[id]),
									})
						}
					/>
				</Cluster>
				<Text tone="sub" as="p">
					{level ? LEVEL_LINE[level] : copy.newLeague.customDifficulty}
				</Text>
			</Stack>
		</FieldGroup>
	);
};
