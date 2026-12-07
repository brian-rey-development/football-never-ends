import { useState } from "react";
import type { View } from "@fne/contract";
import type { KeyboardShortcutCategories } from "../../../common/keyboardShortcuts.ts";
import {
	Button,
	DecisionFlowLayout,
	SectionHeading,
	Stack,
	Table,
} from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { confirmConsequence } from "../../util/confirmConsequence.tsx";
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

	const editCount = Object.keys(edits).length;
	const resetAll = async () => {
		const confirmed = await confirmConsequence({
			title: copy.keyboardShortcuts.confirm.title,
			consequences: [
				fill(copy.keyboardShortcuts.confirm.count, { count: editCount }),
				...copy.keyboardShortcuts.confirm.lines,
			],
			confirmLabel: copy.keyboardShortcuts.resetAll,
		});
		if (confirmed) {
			change({});
		}
	};

	return (
		<DecisionFlowLayout
			header={{
				title: copy.keyboardShortcuts.pageTitle,
				meta: copy.keyboardShortcuts.details,
			}}
			actions={
				<Button
					variant="danger"
					disabled={editCount === 0}
					reason={copy.keyboardShortcuts.unavailable.noEdits}
					onClick={() => void resetAll()}
				>
					{copy.keyboardShortcuts.resetAll}
				</Button>
			}
		>
			<Stack gap="lg">
				{rowsByCategory(edits).map(({ category, rows }) => (
					<Stack key={category} gap="sm">
						<SectionHeading>
							{copy.keyboardShortcuts.categories[category]}
						</SectionHeading>
						<Table<ShortcutRow>
							dense
							columns={columns}
							rows={rows}
							rowKey={(row) => row.id}
						/>
					</Stack>
				))}
			</Stack>
			<ShortcutDialog
				target={targetKey(target)}
				initialShortcut={dialogShortcut}
				cancel={() => setTarget(undefined)}
				save={save}
			/>
		</DecisionFlowLayout>
	);
};

export default KeyboardShortcuts;
