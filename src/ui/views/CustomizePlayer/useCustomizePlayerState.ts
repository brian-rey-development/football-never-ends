import { useState } from "react";
import type { View } from "@fne/contract";
import { useLocal } from "../../util/local.ts";
import { makeFormActions } from "./formActions.ts";
import { getCanBeVariable, initialFormState } from "./formState.ts";
import { useAutoPos } from "./useAutoPos.ts";

export const useCustomizePlayerState = (props: View<"customizePlayer">) => {
	const { godMode, minContract, phase, season } = useLocal([
		"godMode",
		"minContract",
		"phase",
		"season",
	]);

	const [state, setState] = useState(() => initialFormState(props, season));

	const tid = Number.parseInt(String(state.p.tid));
	const canBeVariable = getCanBeVariable(props, tid);
	const contractVariable = canBeVariable && state.contractVariable;
	const autoPos = useAutoPos(props.initialAutoPos, state.p.ratings.at(-1));

	const actions = makeFormActions({
		props,
		state,
		setState,
		autoPos,
		contractVariable,
		minContract,
		phase,
		season,
	});

	return {
		...actions,
		godMode,
		state,
		setState,
		tid,
		autoPos,
		canBeVariable,
		contractVariable,
		season,
		phase,
	};
};
