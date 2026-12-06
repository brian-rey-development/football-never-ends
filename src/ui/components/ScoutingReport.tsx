import type { RangeTuple } from "@fne/kernel";
import { copy, fill } from "../copy.ts";
import { useState } from "react";
import { PHASE_TEXT } from "../../common/constants.ts";
import { GRADE_STEP } from "@fne/football";
import type { Phase } from "../../common/types/phase.ts";
import { Button, type ButtonVariant } from "@fne/ui";
import { runAction } from "../util/runAction.ts";
import { toWorker } from "../util/toWorker.ts";

export { UNKNOWN_POT_TITLE } from "./ScoutedRange.tsx";

export type RequestState = {
	enabled: boolean;
	ownPlayer: boolean;
	pending: boolean;
	canRequest: boolean;
	blockedReason?: string;
};

export const reportWhen = (season: number, phase: Phase) =>
	`${season} ${PHASE_TEXT[phase]}`;

const HALF = 2;

const spread = (range: RangeTuple) => {
	const half =
		Math.ceil((range[1] - range[0]) / HALF / GRADE_STEP) * GRADE_STEP;
	return `±${Math.max(half, GRADE_STEP)}`;
};

// The labels are rounded to five points, so a report can tighten a range without changing its label, and the spread shows that it did
export const changeNote = (
	before: RangeTuple | undefined,
	after: RangeTuple,
) => {
	if (!before) {
		return copy.scouting.change.firstRevealed;
	}
	const [from, to] = [spread(before), spread(after)];
	return from === to
		? fill(copy.scouting.change.narrowedSlightly, { to })
		: fill(copy.scouting.change.narrowed, { from, to });
};

const reportLabel = (pending: boolean, short: boolean | undefined) => {
	if (short) {
		return pending
			? copy.scouting.report.cancelShort
			: copy.scouting.report.requestShort;
	}
	return pending ? copy.scouting.report.cancel : copy.scouting.report.request;
};

const sendRequest = async (pid: number, pending: boolean) => {
	const result = await (pending
		? toWorker("main", "cancelScoutingReport", pid)
		: toWorker("main", "requestScoutingReport", pid));
	if (!result.success) {
		throw new Error(result.message);
	}
};

const useRequest = (pid: number, pending: boolean) => {
	const [busy, setBusy] = useState(false);
	const run = () => runAction(setBusy, () => sendRequest(pid, pending));
	return { busy, run };
};

// Hidden for the user's own players and when scouting is off, disabled with the reason when no request is possible
export const ReportButton = ({
	state,
	pid,
	variant,
	className,
	short,
}: {
	state: RequestState;
	pid: number;
	variant?: ButtonVariant;
	className?: string;
	short?: boolean;
}) => {
	const { busy, run } = useRequest(pid, state.pending);
	if (!state.enabled || state.ownPlayer) {
		return null;
	}
	const blocked = !state.pending && !state.canRequest;
	const label = reportLabel(state.pending, short);
	return (
		<Button
			variant={variant}
			className={className}
			disabled={busy || blocked}
			title={blocked ? state.blockedReason : undefined}
			onClick={run}
		>
			{label}
		</Button>
	);
};
