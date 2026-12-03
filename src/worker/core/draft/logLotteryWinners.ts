import logAction from "./logAction.ts";
import logLotteryTxt from "./logLotteryTxt.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { TeamFiltered } from "../../../common/types/team.ts";

const getMoveType = (expectedPick: number, pick: number) => {
	if (expectedPick > pick) {
		return "movedup";
	}
	if (expectedPick < pick) {
		return "moveddown";
	}
	return "normal";
};

const getPickScore = (pick: number) => {
	if (pick === 1) {
		return 20;
	}
	if (pick <= 5) {
		return 10;
	}
	return 0;
};

const logLotteryWinners = (
	teams: TeamFiltered<["tid"]>[],
	tm: number,
	origTm: number,
	pick: number,
	conditions?: Conditions,
) => {
	const idx = teams.findIndex((t) => t.tid === origTm);

	if (idx >= 0) {
		const txt = logLotteryTxt(tm, getMoveType(idx + 1, pick), pick);

		logAction(tm, txt, getPickScore(pick), conditions);
	}
};

export default logLotteryWinners;
