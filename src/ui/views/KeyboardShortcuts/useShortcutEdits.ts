import { useState } from "react";
import type { KeyboardShortcutsLocal } from "../../../common/keyboardShortcuts.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { pruneDefaults, type Edits } from "./model.ts";

export const useShortcutEdits = (initial: KeyboardShortcutsLocal) => {
	const [edits, setEdits] = useState<Edits>(initial ?? {});

	const change = async (next: Edits) => {
		setEdits(next);
		try {
			await toWorker("main", "updateKeyboardShortcuts", pruneDefaults(next));
		} catch (error) {
			showNotification({
				type: "error",
				text: error.message,
				persistent: true,
			});
		}
	};

	return { edits, change };
};
