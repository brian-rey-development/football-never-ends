import { useRef, useState } from "react";
import type { DraftBoardView } from "../../../common/draftBoard.ts";
import { catchAction } from "../../util/runAction.ts";
import { toWorker } from "../../util/toWorker.ts";
import { stateOf, type BoardState } from "./model.ts";

export type SaveStatus = { count: number; failed: boolean };

const save = (draftYear: number, next: BoardState) =>
	catchAction(() =>
		toWorker("main", "saveDraftBoard", {
			draftYear,
			tiers: next.tiers,
			entries: next.entries,
		}),
	);

// Edits show at once and are saved in the background. When the saved board comes back from the worker, or a save fails, the screen takes the worker's version. Every edit reads the latest board, so an undo from a toast long after the edit still applies to the board as it is now
export const useBoard = (view: DraftBoardView) => {
	const [state, setState] = useState(() => stateOf(view));
	const latest = useRef(state);
	const [source, setSource] = useState({
		tiers: view.tiers,
		ranked: view.ranked,
	});
	const [saves, setSaves] = useState<SaveStatus>({ count: 0, failed: false });
	if (source.tiers !== view.tiers || source.ranked !== view.ranked) {
		const fresh = stateOf(view);
		setSource({ tiers: view.tiers, ranked: view.ranked });
		setState(fresh);
		latest.current = fresh;
	}
	const edit = async (change: (current: BoardState) => BoardState) => {
		const next = change(latest.current);
		if (next === latest.current) {
			return true;
		}
		latest.current = next;
		setState(next);
		const saved = await save(view.draftYear, next);
		if (!saved) {
			latest.current = stateOf(view);
			setState(latest.current);
		}
		setSaves((s) => ({ count: s.count + 1, failed: !saved }));
		return saved;
	};
	return { state, edit, saves };
};

export type BoardEdit = ReturnType<typeof useBoard>["edit"];
