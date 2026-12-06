import { useState } from "react";
import { uiStrings } from "../host.ts";
import { CheckboxGroup } from "../controls/Controls.tsx";
import { Popover } from "../controls/Popover.tsx";
import type { Column } from "./tableTypes.ts";

const STORAGE_PREFIX = "fne:columns:";

// Saved choices come back from storage, so anything that is not a list of column keys is ignored
const readHidden = (name: string, fallback: readonly string[]) => {
	try {
		const parsed: unknown = JSON.parse(
			localStorage.getItem(STORAGE_PREFIX + name) ?? "null",
		);
		return Array.isArray(parsed) &&
			parsed.every((key) => typeof key === "string")
			? parsed
			: [...fallback];
	} catch {
		return [...fallback];
	}
};

const writeHidden = (name: string, hidden: readonly string[]) => {
	try {
		localStorage.setItem(STORAGE_PREFIX + name, JSON.stringify(hidden));
	} catch {
		// Private windows can refuse storage, and the choice then lasts only for this visit
	}
};

const labelOf = <Row,>(col: Column<Row>) =>
	col.name ?? (typeof col.label === "string" ? col.label : col.key);

// Configurable columns, for the large tables whose volume of figures justifies it. The first column always stays, the choice is kept per table across visits, and the control is a Columns popover for the panel's actions or the filter bar
export const useColumnChoice = <Row,>(
	columns: readonly Column<Row>[],
	{ name, hidden = [] }: { name: string; hidden?: readonly string[] },
) => {
	const [hiddenKeys, setHidden] = useState(() => readHidden(name, hidden));
	const [first] = columns;
	const shown = columns
		.filter((col) => col === first || !hiddenKeys.includes(col.key))
		.map((col) => col.key);
	const choose = (keys: string[]) => {
		const next = columns
			.map((col) => col.key)
			.filter((key) => !keys.includes(key));
		setHidden(next);
		writeHidden(name, next);
	};
	const control = (
		<Popover
			label={uiStrings().table.columnsLabel}
			trigger={uiStrings().table.columns}
		>
			<CheckboxGroup
				label={uiStrings().table.columnsLabel}
				options={columns.map((col) => ({
					id: col.key,
					label: labelOf(col),
					locked: col === first,
				}))}
				value={shown}
				onChange={choose}
			/>
		</Popover>
	);
	return { columns: columns.filter((col) => shown.includes(col.key)), control };
};
