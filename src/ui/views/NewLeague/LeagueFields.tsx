import type { Dispatch } from "react";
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
	<div className="mb-3">
		<label className="form-label" htmlFor="new-league-name">
			{copy.newLeague.leagueName}
		</label>
		<input
			id="new-league-name"
			className="form-control"
			type="text"
			value={name}
			onChange={(event) => {
				dispatch({
					type: "setName",
					name: event.target.value,
				});
			}}
		/>
	</div>
);

export const StartingSeasonField = ({
	startingSeason,
	setStartingSeason,
}: {
	startingSeason: string;
	setStartingSeason: (startingSeason: string) => void;
}) => (
	<div className="mb-3">
		<label className="form-label" htmlFor="new-league-starting-season">
			{copy.terms.season.label}
		</label>
		<input
			id="new-league-starting-season"
			className="form-control"
			type="text"
			value={startingSeason}
			onChange={(event) => {
				setStartingSeason(event.target.value);
			}}
			inputMode="numeric"
		/>
	</div>
);

export const DifficultyField = ({
	difficulty,
	dispatch,
}: {
	difficulty: number;
	dispatch: Dispatch<Action>;
}) => (
	<div className="mb-3">
		<label className="form-label" htmlFor="new-league-difficulty">
			{copy.newLeague.difficulty}
		</label>
		<select
			id="new-league-difficulty"
			className="form-select mb-2"
			onChange={(event) => {
				dispatch({
					type: "setDifficulty",
					difficulty: event.target.value,
				});
			}}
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
		</select>
		<span className="text-body-secondary">{descriptions.difficulty}</span>
	</div>
);
