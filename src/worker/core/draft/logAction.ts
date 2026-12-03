import { PHASE } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import logEvent from "../../util/logEvent.ts";
import type { Conditions } from "../../../common/types/env.ts";

// Don't show notification during lottery UI, it will spoil it!
const logAction = (
	tid: number,
	text: string,
	score: number,
	conditions?: Conditions,
) => {
	const showNotification =
		tid === g.get("userTid") && g.get("phase") !== PHASE.DRAFT_LOTTERY;
	logEvent(
		{
			type: "draftLottery",
			text,
			showNotification,
			pids: [],
			tids: [tid],
			score,
		},
		conditions,
	);
};

export default logAction;
