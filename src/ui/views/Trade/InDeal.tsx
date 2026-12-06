import { CellCheckbox, Tip } from "@fne/ui";

type InDealProps = {
	label: string;
	checked: boolean;
	blocked: string | undefined;
	onToggle: () => void;
};

export const InDeal = ({ label, checked, blocked, onToggle }: InDealProps) => {
	const box = (
		<CellCheckbox
			label={label}
			checked={checked}
			disabled={blocked !== undefined}
			onChange={onToggle}
		/>
	);
	return blocked ? <Tip tip={blocked}>{box}</Tip> : box;
};
