import { useState } from "react";
import type { View } from "@fne/contract";
import type { KeyboardShortcutCategories } from "../../../common/keyboardShortcuts.ts";
import { Button, Grid, Page, PageHeader, Panel, Table } from "@fne/ui";
import { copy } from "../../copy.ts";
import { shortcutColumns } from "./columns.tsx";
import {
	rowsByCategory,
	withShortcut,
	type ShortcutOrNull,
	type ShortcutRow,
} from "./model.ts";
import { ShortcutDialog } from "./ShortcutDialog.tsx";
import { useShortcutEdits } from "./useShortcutEdits.ts";

type Target = { category: KeyboardShortcutCategories; action: string };

const targetKey = (target: Target | undefined) =>
	target ? `${target.category}.${target.action}` : undefined;

const KeyboardShortcuts = ({
	keyboardShortcutsLocal,
}: View<"keyboardShortcuts">) => {
	const { edits, change } = useShortcutEdits(keyboardShortcutsLocal);
	const [target, setTarget] = useState<Target | undefined>();
	const [dialogShortcut, setDialogShortcut] = useState<ShortcutOrNull>(null);

	const columns = shortcutColumns({
		onEdit: ({ category, action, shortcut }) => {
			setTarget({ category, action });
			setDialogShortcut(shortcut);
		},
		onReset: ({ category, action }) =>
			change(withShortcut(edits, category, action, undefined)),
	});

	const save = (shortcut: ShortcutOrNull) => {
		if (target) {
			change(withShortcut(edits, target.category, target.action, shortcut));
			setTarget(undefined);
			// Keeps the dialog's content in place while it animates out
			setDialogShortcut(shortcut);
		}
	};

	return (
		<Page>
			<PageHeader
				title={copy.keyboardShortcuts.pageTitle}
				actions={
					<Button
						variant="danger"
						disabled={Object.keys(edits).length === 0}
						reason={copy.keyboardShortcuts.unavailable.noEdits}
						onClick={() => change({})}
					>
						{copy.keyboardShortcuts.resetAll}
					</Button>
				}
			/>
			<Grid>
				{rowsByCategory(edits).map(({ category, rows }) => (
					<Panel
						key={category}
						title={copy.keyboardShortcuts.categories[category]}
						span={6}
						flush
					>
						<Table<ShortcutRow>
							dense
							columns={columns}
							rows={rows}
							rowKey={(row) => row.id}
						/>
					</Panel>
				))}
			</Grid>
			<ShortcutDialog
				target={targetKey(target)}
				initialShortcut={dialogShortcut}
				cancel={() => setTarget(undefined)}
				save={save}
			/>
		</Page>
	);
};

export default KeyboardShortcuts;
