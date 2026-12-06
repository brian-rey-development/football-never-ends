import { Select, Text, TextField } from "@fne/ui";
import {
	numericOperators,
	stringOperators,
	type NumericOperator,
	type StringOperator,
} from "../../../common/advancedPlayerSearch.ts";
import { TeamSelect, type TeamChoice } from "../../components/TeamSelect.tsx";
import { copy } from "../../copy.ts";

type Operator = NumericOperator | StringOperator;

export const SelectOperator = ({
	type,
	value,
	onChange,
}: {
	type: "numeric" | "string";
	value: Operator;
	onChange: (value: Operator) => void;
}) => {
	const operators: readonly Operator[] =
		type === "numeric" ? numericOperators : stringOperators;
	return (
		<Select
			aria-label={copy.advancedPlayerSearch.operator}
			value={value}
			onChange={(event) => {
				const next = operators.find((op) => op === event.target.value);
				if (next) {
					onChange(next);
				}
			}}
		>
			{operators.map((operator) => (
				<option key={operator} value={operator}>
					{copy.advancedPlayerSearch.operators[operator]}
				</option>
			))}
		</Select>
	);
};

export const ValueInput = ({
	value,
	onChange,
	errorMessage,
}: {
	value: string;
	onChange: (value: string) => void;
	errorMessage: string | undefined;
}) => (
	<>
		<TextField
			label={copy.advancedPlayerSearch.value}
			placeholder={copy.advancedPlayerSearch.value}
			value={value}
			onChange={onChange}
		/>
		{errorMessage ? <Text tone="alert">{errorMessage}</Text> : null}
	</>
);

type SpecialTeam = "$ALL$" | "$DP$" | "$FA$";

const SPECIAL_TEAMS: TeamChoice<SpecialTeam>[] = [
	{ value: "$ALL$", label: copy.advancedPlayerSearch.teams.all },
	{ value: "$DP$", label: copy.advancedPlayerSearch.teams.draftProspects },
	{ value: "$FA$", label: copy.advancedPlayerSearch.teams.freeAgents },
];

const teamOf = (slug: string): number | SpecialTeam => {
	const special = SPECIAL_TEAMS.find((team) => team.value === slug);
	return special ? special.value : Number(slug.split("_").at(-1));
};

export const SelectTeam = ({
	value,
	onChange,
}: {
	value: string;
	onChange: (value: string) => void;
}) => (
	<TeamSelect
		value={teamOf(value)}
		extra={SPECIAL_TEAMS}
		onChange={(_, slug) => onChange(slug)}
	/>
);
