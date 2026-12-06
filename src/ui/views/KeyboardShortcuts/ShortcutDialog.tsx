import { useEffect, useState } from "react";
import { Button, Dialog, DialogFooter, Stack, Text } from "@fne/ui";
import { copy } from "../../copy.ts";
import {
	formatKeyboardShortcutRaw,
	getEventKey,
} from "../../util/keyboardShortcuts.ts";
import type { ShortcutOrNull } from "./model.ts";

type Save = (shortcut: ShortcutOrNull) => void;

const isPlainEnter = (event: KeyboardEvent) =>
	event.key === "Enter" &&
	!event.altKey &&
	!event.shiftKey &&
	!event.ctrlKey &&
	!event.metaKey;

const useKeyCapture = (shortcut: ShortcutOrNull, save: Save) => {
	const [captured, setCaptured] = useState(shortcut);

	useEffect(() => {
		const handleKeydown = (event: KeyboardEvent) => {
			if (event.isComposing) {
				return;
			}
			if (isPlainEnter(event)) {
				save(captured);
			}
			// Keeps browser shortcuts and the app's own, such as ctrl+k, from running while a key is being recorded
			event.preventDefault();
			event.stopPropagation();
			setCaptured({
				altKey: event.altKey,
				shiftKey: event.shiftKey,
				ctrlKey: event.ctrlKey,
				metaKey: event.metaKey,
				key: getEventKey(event),
			});
		};
		// Capture on the document, before the browser reads Escape as a request to close the dialog
		document.addEventListener("keydown", handleKeydown, true);
		return () => document.removeEventListener("keydown", handleKeydown, true);
	}, [save, captured]);

	return captured;
};

const Contents = ({
	cancel,
	initialShortcut,
	save,
}: {
	cancel: () => void;
	initialShortcut: ShortcutOrNull;
	save: Save;
}) => {
	const shortcut = useKeyCapture(initialShortcut, save);
	return (
		<>
			<Stack gap="sm">
				<Text tone="sub" as="p">
					{copy.keyboardShortcuts.pressKeys}
				</Text>
				<strong>{formatKeyboardShortcutRaw(shortcut)}</strong>
			</Stack>
			<DialogFooter>
				<Button onClick={cancel}>{copy.buttons.cancel}</Button>
				<Button variant="danger" onClick={() => save(null)}>
					{copy.keyboardShortcuts.clear}
				</Button>
				<Button variant="primary" onClick={() => save(shortcut)}>
					{copy.buttons.save}
				</Button>
			</DialogFooter>
		</>
	);
};

export const ShortcutDialog = ({
	target,
	initialShortcut,
	cancel,
	save,
}: {
	target: string | undefined;
	initialShortcut: ShortcutOrNull;
	cancel: () => void;
	save: Save;
}) => (
	<Dialog
		open={target !== undefined}
		onClose={cancel}
		size="sm"
		label={copy.dialogLabels.keyboardShortcut}
	>
		<Contents
			key={target}
			cancel={cancel}
			initialShortcut={initialShortcut}
			save={save}
		/>
	</Dialog>
);
