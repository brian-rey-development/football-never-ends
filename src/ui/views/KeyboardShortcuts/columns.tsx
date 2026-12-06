import { Button, Cluster, Text, VisuallyHidden, type Column } from "@fne/ui";
import { copy } from "../../copy.ts";
import { formatKeyboardShortcutRaw } from "../../util/keyboardShortcuts.ts";
import type { ShortcutRow } from "./model.ts";

const COPY = copy.keyboardShortcuts;

const statusOf = (row: ShortcutRow) => {
	if (row.conflict) {
		return <Text tone="alert">{COPY.conflict}</Text>;
	}
	return row.edited ? COPY.changed : null;
};

export const shortcutColumns = ({
	onEdit,
	onReset,
}: {
	onEdit: (row: ShortcutRow) => void;
	onReset: (row: ShortcutRow) => void;
}): Column<ShortcutRow>[] => [
	{
		key: "name",
		label: COPY.columns.action,
		align: "left",
		fill: true,
		cell: (row) => row.name,
	},
	{
		key: "shortcut",
		label: COPY.columns.shortcut,
		align: "left",
		cell: (row) =>
			row.shortcut === null ? (
				<Text tone="muted">{COPY.none}</Text>
			) : (
				formatKeyboardShortcutRaw(row.shortcut)
			),
	},
	{
		key: "status",
		label: COPY.columns.status,
		align: "left",
		cell: statusOf,
	},
	{
		key: "actions",
		label: <VisuallyHidden>{COPY.columns.actions}</VisuallyHidden>,
		align: "right",
		cell: (row) => (
			<Cluster>
				<Button onClick={() => onEdit(row)}>{copy.buttons.edit}</Button>
				{row.edited ? (
					<Button variant="quiet" onClick={() => onReset(row)}>
						{COPY.reset}
					</Button>
				) : null}
			</Cluster>
		),
	},
];
