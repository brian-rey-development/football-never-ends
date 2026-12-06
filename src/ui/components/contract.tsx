import type { ReactNode } from "react";
import { Cluster, Stack, Tip } from "@fne/ui";
import type { FormattedContract } from "../../common/types/playerFormat.ts";
import { helpers } from "../util/helpers.ts";
import { useLocal } from "../util/local.ts";
import { copy } from "../copy.ts";

// Contract amount doesn't need exp, which may be undefined for a range of seasons
type ContractAmountPlayer = {
	draft: {
		year: number;
	};
	contract: Pick<FormattedContract, "amount" | "rookie" | "remainingSeasons">;
};

type ContractPlayer = ContractAmountPlayer & {
	contract: FormattedContract;
};

const useJustDrafted = (p: ContractAmountPlayer) => {
	const { phase, season } = useLocal(["phase", "season"]);

	return helpers.justDrafted(p, phase, season);
};

const NON_GUARANTEED_CONTRACT_TEXT = copy.contractText.nonGuaranteed;

// For a contract with different amounts in different seasons, since the amount shown is only this season's. Hovering or focusing it shows the amount in each remaining season.
const RemainingSeasons = ({
	children,
	remainingSeasons,
}: {
	children: ReactNode;
	remainingSeasons: NonNullable<FormattedContract["remainingSeasons"]>;
}) => (
	<Tip
		tip={
			<Stack gap="xs">
				{remainingSeasons.map(({ season, amount }) => (
					<Cluster key={season} gap="md" spread>
						<span>{season}</span>
						<span>{helpers.formatCurrency(amount, "M")}</span>
					</Cluster>
				))}
			</Stack>
		}
	>
		<span title={copy.contractText.differentAmounts}>{children}*</span>
	</Tip>
);

const ContractAmount = ({
	p,
	override,
}: {
	p: ContractAmountPlayer;
	override?: number;
}) => {
	const justDrafted = useJustDrafted(p);

	const formatted = helpers.formatCurrency(override ?? p.contract.amount, "M");
	const amount = justDrafted ? (
		<em title={NON_GUARANTEED_CONTRACT_TEXT}>{formatted}</em>
	) : (
		<span>{formatted}</span>
	);

	if (override === undefined && p.contract.remainingSeasons) {
		return (
			<RemainingSeasons remainingSeasons={p.contract.remainingSeasons}>
				{amount}
			</RemainingSeasons>
		);
	}

	return amount;
};

// Text version of ContractAmount, for searching
const formatContractAmount = (p: ContractAmountPlayer, override?: number) => {
	const formatted = helpers.formatCurrency(override ?? p.contract.amount, "M");
	if (override === undefined && p.contract.remainingSeasons) {
		return `${formatted}*`;
	}
	return formatted;
};

export const wrappedContractAmount = (
	p: ContractAmountPlayer,
	override?: number,
) => {
	return {
		value: <ContractAmount p={p} override={override} />,
		sortValue: p.contract.amount,
		searchValue: formatContractAmount(p, override),
	};
};

const ContractExp = ({
	p,
	override,
}: {
	p: ContractPlayer;
	override?: number;
}) => {
	const justDrafted = useJustDrafted(p);

	const { season } = useLocal(["season"]);
	const expiring = season === p.contract.exp;

	const text = override ?? p.contract.exp;
	const title = justDrafted
		? NON_GUARANTEED_CONTRACT_TEXT
		: expiring
			? copy.contractText.expiring
			: undefined;
	const marked = expiring ? <strong>{text}</strong> : text;
	return <span title={title}>{justDrafted ? <em>{marked}</em> : marked}</span>;
};

export const wrappedContractExp = (p: ContractPlayer, override?: number) => {
	const formatted = override ?? p.contract.exp;

	return {
		value: <ContractExp p={p} override={override} />,
		sortValue: formatted,
		searchValue: formatted,
	};
};
