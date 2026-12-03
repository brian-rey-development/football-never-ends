import { useState } from "react";
import type { View } from "@fne/contract";
import { catchAction } from "../../util/runAction.ts";
import { toWorker } from "../../util/toWorker.ts";
import { stateOf, type BoardState } from "./model.ts";

// Edits show at once and are saved in the background. When the saved board comes back from the worker, or a save fails, the screen takes the worker's version
export const useBoard = (props: View<"draftBoard">) => {
	const [state, setState] = useState(() => stateOf(props));
	const [source, setSource] = useState({
		tiers: props.tiers,
		ranked: props.ranked,
	});
	if (source.tiers !== props.tiers || source.ranked !== props.ranked) {
		setSource({ tiers: props.tiers, ranked: props.ranked });
		setState(stateOf(props));
	}
	const edit = async (change: (current: BoardState) => BoardState) => {
		const next = change(state);
		if (next === state) {
			return;
		}
		setState(next);
		const saved = await catchAction(() =>
			toWorker("main", "saveDraftBoard", {
				draftYear: props.draftYear,
				tiers: next.tiers,
				entries: next.entries,
			}),
		);
		if (!saved) {
			setState(stateOf(props));
		}
	};
	return { state, edit };
};

export type BoardEdit = ReturnType<typeof useBoard>["edit"];
