import { Button, Cluster } from "@fne/ui";
import type { ChangeEvent, Dispatch } from "react";
import { PHASE } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { copy, fill } from "../../copy.ts";
import { confirm } from "../../util/confirm.tsx";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
import { ImportCsvButton } from "./ImportCsvButton.tsx";
import { exportScheduleCSV } from "./scheduleCsv.ts";
import type { Schedule, ScheduleAction, Team } from "./types.ts";

type EditorButtonsProps = {
	allStarGame: number | null;
	allStarGameAlreadyHappened: boolean;
	canRegenerateSchedule: boolean;
	maxDayAlreadyPlayed: number;
	phase: Phase;
	tradeDeadline: number;
	schedule: Schedule;
	teams: Team[];
	saving: boolean;
	regenerated: boolean;
	dispatch: Dispatch<ScheduleAction>;
	onSaving: (saving: boolean) => void;
	onSaved: () => void;
	onRegenerate: () => void;
	onFileUpload: (event: ChangeEvent<HTMLInputElement>) => void;
};

const informAndDelete = (
	dispatch: Dispatch<ScheduleAction>,
	special: "allStarGame" | "tradeDeadline",
	errorMessage: string,
) => {
	dispatch({ type: "deleteSpecial", special });
	showNotification({
		type: "info",
		text: errorMessage,
	});
};

const placeAllStarGame = ({
	allStarGame,
	allStarGameAlreadyHappened,
	dispatch,
}: EditorButtonsProps) => {
	let errorMessage;
	if (allStarGameAlreadyHappened) {
		errorMessage = copy.scheduleEditor.asgHappened;
	} else if (allStarGame === null) {
		errorMessage = copy.scheduleEditor.asgDisabled;
	} else if (allStarGame === -1) {
		errorMessage = copy.scheduleEditor.asgPlayoffs;
	}

	if (errorMessage) {
		informAndDelete(dispatch, "allStarGame", errorMessage);
		return;
	}

	dispatch({
		type: "placeSpecial",
		special: "allStarGame",
		value: allStarGame!,
	});
};

const placeTradeDeadline = ({
	phase,
	tradeDeadline,
	dispatch,
}: EditorButtonsProps) => {
	let errorMessage;
	if (phase >= PHASE.AFTER_TRADE_DEADLINE) {
		errorMessage = copy.scheduleEditor.deadlineHappened;
	} else if (tradeDeadline === 1) {
		errorMessage = copy.scheduleEditor.deadlineDisabled;
	}

	if (errorMessage) {
		informAndDelete(dispatch, "tradeDeadline", errorMessage);
		return;
	}

	dispatch({
		type: "placeSpecial",
		special: "tradeDeadline",
		value: tradeDeadline,
	});
};

const clearAll = async ({
	dispatch,
	maxDayAlreadyPlayed,
}: EditorButtonsProps) => {
	const proceed = await confirm(copy.scheduleEditor.clearConfirm, {
		okText: copy.scheduleEditor.clear,
	});
	if (proceed) {
		dispatch({
			type: "clearSchedule",
			maxDayAlreadyPlayed,
		});
	}
};

const requestRegenerate = ({
	canRegenerateSchedule,
	onRegenerate,
}: EditorButtonsProps) => {
	if (!canRegenerateSchedule) {
		showNotification({
			type: "error",
			text: copy.scheduleEditor.regenerateBlocked,
		});
		return;
	}

	onRegenerate();
};

const save = async ({
	regenerated,
	schedule,
	onSaving,
	onSaved,
}: EditorButtonsProps) => {
	onSaving(true);

	try {
		await toWorker("main", "setScheduleFromEditor", {
			regenerated,
			schedule,
		});
	} catch (error) {
		showNotification({
			type: "error",
			text: fill(copy.scheduleEditor.saveError, {
				message: error.message,
			}),
		});
		throw error;
	}

	showNotification({
		type: "success",
		text: copy.scheduleEditor.saved,
	});

	onSaved();
	onSaving(false);
};

export const ScheduleActions = (props: EditorButtonsProps) => (
	<Cluster>
		<Button disabled={props.saving} onClick={() => placeAllStarGame(props)}>
			{copy.scheduleEditor.placeAsg}
		</Button>
		<Button disabled={props.saving} onClick={() => placeTradeDeadline(props)}>
			{copy.scheduleEditor.placeDeadline}
		</Button>
		<Button disabled={props.saving} onClick={() => requestRegenerate(props)}>
			{copy.scheduleEditor.regenerate}
		</Button>
		<Button disabled={props.saving} onClick={() => clearAll(props)}>
			{copy.scheduleEditor.clear}
		</Button>
		<Button onClick={() => exportScheduleCSV(props.schedule, props.teams)}>
			{copy.scheduleEditor.exportCsv}
		</Button>
		<ImportCsvButton
			disabled={props.saving}
			onFileUpload={props.onFileUpload}
		/>
	</Cluster>
);

export const SaveButton = (props: EditorButtonsProps) => (
	<Button variant="primary" disabled={props.saving} onClick={() => save(props)}>
		{copy.scheduleEditor.save}
	</Button>
);
