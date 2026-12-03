import { getTradeBlockedReason } from "../../../common/transactionPhases.ts";
import { useLocal } from "../../util/local.ts";

export const useBlocked = () =>
	getTradeBlockedReason(
		useLocal([
			"challengeNoTrades",
			"gameOver",
			"otherTeamsWantToHire",
			"phase",
			"spectator",
		]),
	);
