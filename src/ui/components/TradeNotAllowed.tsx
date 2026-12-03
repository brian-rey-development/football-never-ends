import { PHASE } from "../../common/constants.ts";
import type { TradeBlockedReason } from "../../common/transactionPhases.ts";
import { helpers } from "../util/helpers.ts";
import { useLocal } from "../util/local.ts";
import { copy, fill } from "../copy.ts";
import { richInline } from "../util/richText.tsx";

const T = copy.tradeNotAllowed;

export const TradeBlockedText = ({
	reason,
}: {
	reason: TradeBlockedReason;
}) => {
	const { phase } = useLocal(["phase"]);

	if (reason === "spectator") {
		return <>{T.spectator}</>;
	}

	if (reason === "challengeNoTrades") {
		return <>{richInline(T.challengeNoTrades)}</>;
	}

	if (reason === "otherTeamsWantToHire") {
		return (
			<>
				{richInline(T.otherTeamsWantToHire, {
					link: <a href={helpers.leagueUrl(["new_team"])}>{T.jobOffersLink}</a>,
				})}
			</>
		);
	}

	return (
		<>
			{fill(T.phase, {
				when: phase === PHASE.AFTER_TRADE_DEADLINE ? T.afterDeadline : T.now,
			})}
		</>
	);
};
