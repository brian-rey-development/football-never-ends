import {
	Button,
	Checkbox,
	Cluster,
	FormField,
	FormGrid,
	NumberField,
	Stack,
	Text,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { bindValue } from "./bindValue.ts";
import type { FormState, HandleChange, SetFormState } from "./formState.ts";
import { MILLIONS, MILLIONS_DECIMALS, YEAR } from "./limits.ts";

type ContractProps = {
	state: FormState;
	setState: SetFormState;
	godMode: boolean;
	canBeVariable: boolean;
	contractVariable: boolean;
	contractStart: number;
	handleChange: HandleChange;
	onToggleVariable: () => void;
};

type AmountProps = {
	label: string;
	value: string;
	onChange: (value: string) => void;
	disabled: boolean;
};

const AmountField = ({ label, ...field }: AmountProps) => (
	<NumberField
		label={label}
		prefix="$"
		suffix="M"
		decimals={MILLIONS_DECIMALS}
		{...MILLIONS}
		{...field}
	/>
);

const VariableSwitch = ({
	godMode,
	canBeVariable,
	contractVariable,
	onToggleVariable,
}: ContractProps) => (
	<Stack gap="xs">
		<Checkbox
			label={copy.customizePlayer.contractVariable}
			checked={contractVariable}
			onChange={onToggleVariable}
			disabled={!godMode || !canBeVariable}
		/>
		{canBeVariable ? null : (
			<Text tone="sub" as="span">
				{copy.customizePlayer.contractVariableNote}
			</Text>
		)}
	</Stack>
);

const SeasonRow = ({
	amount,
	index,
	state,
	setState,
	godMode,
	contractStart,
}: ContractProps & { amount: string; index: number }) => {
	const contractSeason = contractStart + index;
	const isLast = index === state.contractAmounts.length - 1;
	return (
		<Cluster>
			<Text tone="sub" as="span">
				{contractSeason}
			</Text>
			<AmountField
				label={fill(copy.customizePlayer.contractAmountFor, {
					season: contractSeason,
				})}
				value={amount}
				onChange={(value) => {
					setState((prevState) => ({
						...prevState,
						contractAmounts: prevState.contractAmounts.map((amount2, j) =>
							j === index ? value : amount2,
						),
					}));
				}}
				disabled={!godMode}
			/>
			{isLast && state.contractAmounts.length > 1 ? (
				<Button
					variant="quiet"
					onClick={() => {
						setState((prevState) => ({
							...prevState,
							contractAmounts: prevState.contractAmounts.slice(0, -1),
						}));
					}}
					disabled={!godMode}
					reason={copy.terms.unavailable.godMode}
					title={copy.customizePlayer.removeLast}
				>
					{copy.customizePlayer.remove}
				</Button>
			) : null}
		</Cluster>
	);
};

const VariableAmounts = (props: ContractProps) => (
	<Stack gap="sm">
		{props.state.contractAmounts.map((amount, i) => (
			<SeasonRow key={i} {...props} amount={amount} index={i} />
		))}
		<Cluster>
			<Button
				onClick={() => {
					props.setState((prevState) => ({
						...prevState,
						contractAmounts: [
							...prevState.contractAmounts,
							prevState.contractAmounts.at(-1)!,
						],
					}));
				}}
				disabled={!props.godMode}
				reason={copy.terms.unavailable.godMode}
			>
				{copy.customizePlayer.addSeason}
			</Button>
		</Cluster>
	</Stack>
);

const FlatAmount = ({ state, godMode, handleChange }: ContractProps) => (
	<FormGrid columns={2}>
		<FormField label={copy.customizePlayer.contractAmount}>
			<AmountField
				label={copy.customizePlayer.contractAmount}
				value={String(state.p.contract.amount)}
				onChange={bindValue(handleChange, "contract", "amount")}
				disabled={!godMode}
			/>
		</FormField>
		<FormField label={copy.customizePlayer.contractExp}>
			<NumberField
				label={copy.customizePlayer.contractExp}
				value={String(state.p.contract.exp)}
				onChange={bindValue(handleChange, "contract", "exp")}
				disabled={!godMode}
				{...YEAR}
			/>
		</FormField>
	</FormGrid>
);

export const ContractField = (props: ContractProps) => (
	<Stack>
		<VariableSwitch {...props} />
		{props.contractVariable ? (
			<VariableAmounts {...props} />
		) : (
			<FlatAmount {...props} />
		)}
	</Stack>
);
