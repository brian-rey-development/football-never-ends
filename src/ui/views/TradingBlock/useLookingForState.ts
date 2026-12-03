import { useState, type Dispatch, type SetStateAction } from "react";
import {
	getInitialState,
	type LookingForState,
} from "../../../common/lookingFor.ts";

export type SetLookingForState = Dispatch<SetStateAction<LookingForState>>;

const useLookingForState = (savedLookingFor: LookingForState | undefined) => {
	const [state, setState] = useState(savedLookingFor ?? getInitialState);

	const resetState = () => {
		setState(getInitialState());
	};

	return [state, setState, resetState] as const;
};

export default useLookingForState;
