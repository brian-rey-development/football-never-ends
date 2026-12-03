import clsx from "clsx";
import {
	numericOperators,
	stringOperators,
	type NumericOperator,
	type StringOperator,
} from "../../../common/advancedPlayerSearch.ts";
import useDropdownOptions from "../../hooks/useDropdownOptions.tsx";
import { copy } from "../../copy.ts";
import { OptionDropdown } from "../PlayerGraphs/index.tsx";

const NUMERIC_OPERATOR_TEXT: Partial<Record<string, string>> = {
	">": "greater than",
	"<": "less than",
	">=": "greater than or equal to",
	"<=": "less than or equal to",
	"=": "equals",
	"!=": "does not equal",
};

export const SelectOperator = <
	Type extends "numeric" | "string",
	Value extends NumericOperator | StringOperator = Type extends "numeric"
		? NumericOperator
		: StringOperator,
>({
	type,
	value,
	onChange,
}: {
	type: Type;
	value: Value;
	onChange: (value: Value) => void;
}) => {
	const operators = type === "numeric" ? numericOperators : stringOperators;
	const textOverrides = type === "numeric" ? NUMERIC_OPERATOR_TEXT : undefined;

	return (
		<select
			className="form-select"
			value={value}
			onChange={(event) => {
				// The options are the operators for this type, so the value is one of them
				onChange(event.target.value as Value);
			}}
			style={{
				width: 150,
			}}
		>
			{operators.map((operator) => {
				return (
					<option key={operator} value={operator}>
						{textOverrides?.[operator] ?? operator}
					</option>
				);
			})}
		</select>
	);
};

export const ValueInput = ({
	type,
	value,
	onChange,
	errorMessage,
}: {
	type: "numeric" | "string";
	value: string;
	onChange: (value: string) => void;
	errorMessage: string | undefined;
}) => {
	return (
		<div>
			<input
				type="text"
				className={clsx("form-control", {
					"is-invalid": errorMessage,
				})}
				inputMode={type === "numeric" ? "numeric" : undefined}
				value={value}
				onChange={(event) => {
					onChange(event.target.value);
				}}
				style={{
					width: 150,
				}}
			/>
			{errorMessage ? (
				<div className="text-danger form-text">{errorMessage}</div>
			) : null}
		</div>
	);
};

export const SelectTeam = ({
	value,
	onChange,
}: {
	value: string;
	onChange: (value: string) => void;
}) => {
	const teams = [
		{ key: "$ALL$", label: copy.advancedPlayerSearch.teams.all },
		{ key: "$DP$", label: copy.advancedPlayerSearch.teams.draftProspects },
		{ key: "$FA$", label: copy.advancedPlayerSearch.teams.freeAgents },
		...useDropdownOptions({ type: "teams" }).map((option) => ({
			...option,
			key: option.urlPart ?? option.key,
		})),
	];

	return (
		<select
			className="form-select"
			value={value}
			onChange={(event) => {
				onChange(event.target.value);
			}}
			style={{
				width: 308,
			}}
		>
			{teams.map((x) => {
				return <OptionDropdown key={x.key} value={x} />;
			})}
		</select>
	);
};
