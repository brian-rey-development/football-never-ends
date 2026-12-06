import { useState } from "react";
import { shuffle } from "../../../common/random.ts";
import { toWorker } from "../../util/toWorker.ts";

export const useFantasyDraftState = (initialTids: number[]) => {
	const [order, setOrder] = useState(initialTids);
	const [starting, setStarting] = useState(false);
	const randomize = () => {
		const next = [...order];
		shuffle(next);
		setOrder(next);
	};
	const start = () => {
		setStarting(true);
		void toWorker("main", "startFantasyDraft", order);
	};
	return { order, setOrder, starting, randomize, start };
};

export type FantasyDraftState = ReturnType<typeof useFantasyDraftState>;
