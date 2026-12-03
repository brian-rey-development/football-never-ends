import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { View } from "@fne/contract";
import { useBlocker } from "../../hooks/useBlocker.ts";
import { useLocal } from "../../util/local.ts";
import { useCsvImport } from "./useCsvImport.ts";
import { scheduleReducer } from "./scheduleReducer.ts";

const useScheduleEditorState = (
	scheduleProp: View<"scheduleEditor">["schedule"],
) => {
	const [schedule, dispatchUnwrapped] = useReducer(
		scheduleReducer,
		scheduleProp,
	);
	const { setDirty } = useBlocker();

	const dispatch: typeof dispatchUnwrapped = useCallback(
		(action) => {
			// Don't set dirty true when simming a game
			if (action.type !== "resetSchedule" || action.dirty) {
				setDirty(true);
			}
			dispatchUnwrapped(action);
		},
		[setDirty],
	);

	// Reset the saved schedule state when simming a game or something else that will affect this
	const isFirstRender = useRef(true);
	useEffect(() => {
		if (isFirstRender.current) {
			isFirstRender.current = false;
		} else {
			dispatch({ type: "resetSchedule", schedule: scheduleProp, dirty: false });
		}
	}, [dispatch, scheduleProp]);

	return { schedule, dispatch, setDirty };
};

const useRegenerateState = () => {
	const [showModal, setShowModal] = useState(false);
	const [regenerated, setRegenerated] = useState(false);
	return { showModal, setShowModal, regenerated, setRegenerated };
};

export const useScheduleEditor = (props: View<"scheduleEditor">) => {
	const { phase, userTid, godMode } = useLocal(["phase", "userTid", "godMode"]);
	const [showSummaryStatistics, setShowSummaryStatistics] = useState(false);
	const { schedule, dispatch, setDirty } = useScheduleEditorState(
		props.schedule,
	);
	const [saving, setSaving] = useState(false);
	const regen = useRegenerateState();
	const handleFileUpload = useCsvImport(
		schedule,
		props.teams,
		props.maxDayAlreadyPlayed,
		dispatch,
	);

	return {
		phase,
		userTid,
		godMode,
		showSummaryStatistics,
		showSummary: () => {
			setShowSummaryStatistics(true);
		},
		schedule,
		dispatch,
		setDirty,
		saving,
		setSaving,
		regen,
		handleFileUpload,
	};
};
