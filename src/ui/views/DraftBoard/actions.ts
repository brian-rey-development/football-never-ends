import type { BoardProspect } from "../../../common/draftBoard.ts";
import { copy, fill } from "../../copy.ts";
import {
	addEntries,
	removeEntries,
	removeEntry,
	restoreEntry,
	type BoardState,
} from "./model.ts";
import { offerUndo } from "./undo.tsx";
import type { BoardEdit } from "./useBoard.ts";

const BOARD = copy.draftBoard.board;

type Prospects = Map<number, BoardProspect>;

const addedText = (pids: number[], prospects: Prospects) =>
	pids.length === 1
		? fill(BOARD.added, { name: prospects.get(pids[0]!)?.name ?? "" })
		: fill(BOARD.addedMany, { count: pids.length });

// Adding and removing run at once and offer their undo, which reverses only that change, so edits made in between survive it
export const boardActions = (
	state: BoardState,
	edit: BoardEdit,
	prospects: Prospects,
) => ({
	add: async (pids: number[]) => {
		const fresh = pids.filter(
			(pid) => !state.entries.some((e) => e.pid === pid),
		);
		if (fresh.length > 0 && (await edit((s) => addEntries(s, fresh)))) {
			offerUndo({
				text: addedText(fresh, prospects),
				action: BOARD.addAction,
				undo: () => edit((s) => removeEntries(s, fresh)),
			});
		}
	},
	remove: async (pid: number) => {
		const at = state.entries.findIndex((e) => e.pid === pid);
		const entry = state.entries[at];
		if (entry && (await edit((s) => removeEntry(s, pid)))) {
			offerUndo({
				text: fill(BOARD.removed, { name: prospects.get(pid)?.name ?? "" }),
				action: BOARD.removeAction,
				undo: () => edit((s) => restoreEntry(s, entry, at)),
			});
		}
	},
});

export type BoardActions = ReturnType<typeof boardActions>;
