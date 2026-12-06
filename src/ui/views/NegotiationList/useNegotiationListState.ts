import { useState } from "react";
import { ALL_POSITIONS } from "../FreeAgents/model.ts";

export const useNegotiationListState = () => {
	const [pos, setPos] = useState(ALL_POSITIONS);
	return { pos, setPos };
};
