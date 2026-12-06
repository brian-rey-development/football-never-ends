import { Menu, type MenuItem } from "@fne/ui";
import { copy } from "../../copy.ts";

const C = copy.settings.editors.common;

type ResetMenuProps = {
	// Undefined when there is no built-in list to go back to
	onDefault: (() => void) | undefined;
	onClear: () => void;
	onSetAllWeights: () => void;
};

// The three ways to start a list over, which sit under one button because each one throws the current rows away
export const ResetMenu = ({
	onDefault,
	onClear,
	onSetAllWeights,
}: ResetMenuProps) => {
	const items: MenuItem[] = [
		{ id: "clear", label: C.clear, icon: "eraser", onSelect: onClear },
		{
			id: "weights",
			label: C.setAllWeights,
			icon: "equal",
			onSelect: onSetAllWeights,
		},
	];
	if (onDefault) {
		items.unshift({
			id: "default",
			label: C.default,
			icon: "undo",
			onSelect: onDefault,
		});
	}
	return <Menu label={C.reset} trigger={C.reset} items={items} />;
};
