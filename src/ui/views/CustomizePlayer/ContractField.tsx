import { CurrencyInputGroup } from "../../components/CurrencyInputGroup.tsx";
import { copy, fill } from "../../copy.ts";
import type { FormState, HandleChange, SetFormState } from "./formState.ts";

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

const VariableSwitch = ({
	godMode,
	canBeVariable,
	contractVariable,
	onToggleVariable,
}: ContractProps) => (
	<div className="form-check form-switch mb-2">
		<input
			className="form-check-input"
			type="checkbox"
			role="switch"
			id="customize-player-contract-variable"
			checked={contractVariable}
			onChange={onToggleVariable}
			disabled={!godMode || !canBeVariable}
			aria-describedby={
				canBeVariable ? undefined : "customize-player-contract-variable-note"
			}
		/>
		<label
			className="form-check-label"
			htmlFor="customize-player-contract-variable"
		>
			{copy.customizePlayer.contractVariable}
		</label>
		{canBeVariable ? null : (
			<div
				className="form-text mt-0"
				id="customize-player-contract-variable-note"
			>
				{copy.customizePlayer.contractVariableNote}
			</div>
		)}
	</div>
);

const RemoveLastButton = ({
	setState,
	godMode,
}: {
	setState: SetFormState;
	godMode: boolean;
}) => (
	<button
		type="button"
		className="btn btn-link text-danger p-0"
		onClick={() => {
			setState((prevState) => ({
				...prevState,
				contractAmounts: prevState.contractAmounts.slice(0, -1),
			}));
		}}
		disabled={!godMode}
		title={copy.customizePlayer.removeLast}
	>
		{copy.customizePlayer.remove}
	</button>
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
		<div className="d-flex align-items-center gap-2 mb-2">
			<span>{contractSeason}</span>
			<CurrencyInputGroup displayUnit="M" style={{ width: "auto" }}>
				<input
					type="text"
					className="form-control"
					aria-label={fill(copy.customizePlayer.contractAmountFor, {
						season: contractSeason,
					})}
					onChange={(event) => {
						const value = event.target.value;
						setState((prevState) => ({
							...prevState,
							contractAmounts: prevState.contractAmounts.map((amount2, j) =>
								j === index ? value : amount2,
							),
						}));
					}}
					value={amount}
					disabled={!godMode}
				/>
			</CurrencyInputGroup>
			{isLast && state.contractAmounts.length > 1 ? (
				<RemoveLastButton setState={setState} godMode={godMode} />
			) : null}
		</div>
	);
};

const VariableAmounts = (props: ContractProps) => (
	<>
		{props.state.contractAmounts.map((amount, i) => (
			<SeasonRow key={i} {...props} amount={amount} index={i} />
		))}
		<button
			type="button"
			className="btn btn-secondary btn-sm"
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
		>
			{copy.customizePlayer.addSeason}
		</button>
	</>
);

const FlatAmount = ({ state, godMode, handleChange }: ContractProps) => (
	<div className="d-flex align-items-center gap-2">
		<CurrencyInputGroup displayUnit="M" style={{ width: "auto" }}>
			<input
				id="customize-player-contract-amount"
				type="text"
				className="form-control"
				aria-label={copy.customizePlayer.contractAmount}
				onChange={handleChange.bind(null, "contract", "amount")}
				value={state.p.contract.amount}
				disabled={!godMode}
			/>
		</CurrencyInputGroup>
		<span>{copy.customizePlayer.thru}</span>
		<input
			id="customize-player-contract-exp"
			type="text"
			className="form-control"
			style={{ width: "6rem" }}
			aria-label={copy.customizePlayer.contractExp}
			onChange={handleChange.bind(null, "contract", "exp")}
			value={state.p.contract.exp}
			disabled={!godMode}
		/>
	</div>
);

export const ContractField = (props: ContractProps) => (
	<div
		className="col-12 mb-3"
		role="group"
		aria-labelledby="customize-player-contract"
	>
		<div className="form-label" id="customize-player-contract">
			{copy.terms.contract.label}
		</div>
		<VariableSwitch {...props} />
		{props.contractVariable ? (
			<VariableAmounts {...props} />
		) : (
			<FlatAmount {...props} />
		)}
	</div>
);
