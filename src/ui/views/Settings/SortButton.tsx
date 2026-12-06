import { Menu, type MenuItem } from "@fne/ui";
import type { PLAYER_BIO_INFO_SORT_DEFAULT } from "./playerBioInfoState.ts";
import { safeLocalStorage } from "../../util/safeLocalStorage.ts";
import { copy, fill } from "../../copy.ts";

const T = copy.settings.editors.sort;

type SortDirection = "asc" | "desc";

// Sort a list by name or by weight (frequency in the code)
export const SortButton = <NameField extends string>({
	nameField,
	nameLabel,
	storageKey,
	onClick,
}: {
	nameField: NameField;
	nameLabel: string;

	// Player bio info sorts are remembered in localStorage, since they are used to sort lists when they are first shown
	storageKey?: keyof typeof PLAYER_BIO_INFO_SORT_DEFAULT;

	onClick: (field: NameField | "frequency", direction: SortDirection) => void;
}) => {
	const handleClick = (
		field: NameField | "frequency",
		direction: SortDirection,
	) => {
		if (storageKey) {
			let prev;
			try {
				const temp = safeLocalStorage.getItem("playerBioInfoSort");
				if (temp) {
					prev = JSON.parse(temp);
				}
			} catch {}

			if (!prev) {
				prev = {};
			}

			prev[storageKey] = [field, direction];
			safeLocalStorage.setItem("playerBioInfoSort", JSON.stringify(prev));
		}

		onClick(field, direction);
	};

	const items: MenuItem[] = [
		{
			id: "name-asc",
			label: fill(T.asc, { label: nameLabel }),
			icon: "arrowUp",
			onSelect: () => handleClick(nameField, "asc"),
		},
		{
			id: "name-desc",
			label: fill(T.desc, { label: nameLabel }),
			icon: "arrowDown",
			onSelect: () => handleClick(nameField, "desc"),
		},
		{
			id: "weight-asc",
			label: T.weightAsc,
			icon: "arrowUp",
			onSelect: () => handleClick("frequency", "asc"),
		},
		{
			id: "weight-desc",
			label: T.weightDesc,
			icon: "arrowDown",
			onSelect: () => handleClick("frequency", "desc"),
		},
	];

	return <Menu label={T.toggle} trigger={T.toggle} items={items} />;
};
