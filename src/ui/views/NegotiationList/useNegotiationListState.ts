import { useViewState } from "@fne/ui";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";

export const useNegotiationListState = () => {
	const [pos, setPos] = useViewState("position", ALL_POSITIONS);
	return { pos, setPos };
};
