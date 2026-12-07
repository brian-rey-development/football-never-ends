import { useRef } from "react";
import type { DraftBoardView } from "../../../common/draftBoard.ts";
import { useViewState, type RowInspect } from "@fne/ui";
import { boardActions } from "./actions.ts";
import { prospectsOf } from "./model.ts";
import { useBoard } from "./useBoard.ts";

// Everything the board, the pool and the prospect sheet share. The open prospect is view state, so leaving the room and coming back finds the same prospect open
export const useRoom = (view: DraftBoardView) => {
	const { state, edit, saves } = useBoard(view);
	const prospects = prospectsOf(view);
	const [inspected, setInspected] = useViewState<number | undefined>(
		"inspect",
		undefined,
	);
	const opener = useRef<HTMLElement | null>(null);
	return {
		view,
		state,
		edit,
		saves,
		prospects,
		actions: boardActions(state, edit, prospects),
		inspected,
		inspect: (pid: number, from: HTMLElement) => {
			opener.current = from;
			setInspected(pid);
		},
		close: () => setInspected(undefined),
		returnFocus: () => opener.current,
	};
};

export type Room = ReturnType<typeof useRoom>;

export const inspectOf = (room: Room, pid: number): RowInspect => ({
	open: room.inspected === pid,
	onOpen: (row) => room.inspect(pid, row),
});
