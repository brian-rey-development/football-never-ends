import type { Dispatch } from "react";
import { FormField, Select, TextField } from "@fne/ui";
import { copy } from "../../copy.ts";
import { DIFFICULTY } from "../../../common/constants.ts";
import { descriptions } from "../Settings/settings.tsx";
import type { Action } from "./newLeagueReducer.ts";

export const LeagueNameField = ({
	name,
	dispatch,
}: {
	name: string;
	dispatch: Dispatch<Action>;
}) => (
	<FormField label={copy.newLeague.leagueName} htmlFor="new-league-name">
		<TextField
			id="new-league-name"
			label={copy.newLeague.leagueName}
			value={name}
			onChange={(value) => dispatch({ type: "setName", name: value })}
		/>
	</FormField>
);

export const StartingSeasonField = ({
	startingSeason,
	setStartingSeason,
}: {
	startingSeason: string;
	setStartingSeason: (startingSeason: string) => void;
}) => (
	<FormField
		label={copy.terms.season.label}
		htmlFor="new-league-starting-season"
	>
		<TextField
			id="new-league-starting-season"
			label={copy.terms.season.label}
			value={startingSeason}
			onChange={setStartingSeason}
			inputMode="numeric"
		/>
	</FormField>
);

export const DifficultyField = ({
	difficulty,
	dispatch,
}: {
	difficulty: number;
	dispatch: Dispatch<Action>;
}) => (
	<FormField
		label={copy.newLeague.difficulty}
		htmlFor="new-league-difficulty"
		hint={descriptions.difficulty}
	>
		<Select
			id="new-league-difficulty"
			onChange={(event) =>
				dispatch({ type: "setDifficulty", difficulty: event.target.value })
			}
			value={difficulty}
		>
			{Object.entries(DIFFICULTY).map(([text, numeric]) => (
				<option key={numeric} value={numeric}>
					{text}
				</option>
			))}
			{!Object.values(DIFFICULTY).includes(difficulty) ? (
				<option value={difficulty}>{copy.newLeague.customDifficulty}</option>
			) : null}
		</Select>
	</FormField>
);
