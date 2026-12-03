import { Dropdown } from "react-bootstrap";
import type { ChangeEvent, Dispatch } from "react";
import { PHASE } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { IMPORT_FILE_STYLE } from "../../components/ImportFileButton.tsx";
import { StickyBottomButtons } from "../../components/StickyBottomButtons.tsx";
import { copy, fill } from "../../copy.ts";
import { confirm } from "../../util/confirm.tsx";
import { resetFileInput } from "../../util/resetFileInput.ts";
import { showNotification } from "../../util/showNotification.ts";
import { toWorker } from "../../util/toWorker.ts";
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

const ImportItem = ({ onFileUpload }: EditorButtonsProps) => (
	<Dropdown.Item
		// Like <ImportFileButton>
		as="div"
		style={{ position: "relative", overflow: "hidden" }}
	>
		{copy.scheduleEditor.importCsv}
		<input
			className="cursor-pointer"
			type="file"
			accept=".csv,text/csv"
			style={IMPORT_FILE_STYLE}
			onClick={resetFileInput}
			onChange={onFileUpload}
		/>
	</Dropdown.Item>
);

const ActionsDropdown = (props: EditorButtonsProps) => (
	<Dropdown>
		<Dropdown.Toggle variant="secondary" disabled={props.saving}>
			{copy.scheduleEditor.actions}
		</Dropdown.Toggle>
		<Dropdown.Menu>
			<Dropdown.Item onClick={() => placeAllStarGame(props)}>
				{copy.scheduleEditor.placeAsg}
			</Dropdown.Item>
			<Dropdown.Item onClick={() => placeTradeDeadline(props)}>
				{copy.scheduleEditor.placeDeadline}
			</Dropdown.Item>
			<Dropdown.Item onClick={() => requestRegenerate(props)}>
				{copy.scheduleEditor.regenerate}
			</Dropdown.Item>
			<Dropdown.Item onClick={() => clearAll(props)}>
				{copy.scheduleEditor.clear}
			</Dropdown.Item>
			<Dropdown.Divider />
			<Dropdown.Item
				onClick={() => {
					exportScheduleCSV(props.schedule, props.teams);
				}}
			>
				{copy.scheduleEditor.exportCsv}
			</Dropdown.Item>
			<ImportItem {...props} />
		</Dropdown.Menu>
	</Dropdown>
);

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

export const EditorButtons = (props: EditorButtonsProps) => (
	<StickyBottomButtons>
		<ActionsDropdown {...props} />
		<button
			className="btn btn-primary ms-auto"
			disabled={props.saving}
			onClick={() => save(props)}
		>
			{copy.scheduleEditor.save}
		</button>
	</StickyBottomButtons>
);
