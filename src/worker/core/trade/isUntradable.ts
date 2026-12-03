import { PHASE } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { timeBetweenGames } from "../../../common/timeBetweenGames.ts";
import { getContractSummary } from "../contract/index.ts";

type Untradable =
	| {
			untradable: false;
			untradableMsg?: string;
	  }
	| {
			untradable: true;
			untradableMsg: string;
	  };

// If the season is over, can't trade players whose contracts are expired
const hasExpiredContract = (p: PlayerWithoutKey) => {
	const contract = getContractSummary(p);
	return (
		contract !== undefined &&
		contract.exp <= g.get("season") &&
		g.get("phase") > PHASE.PLAYOFFS &&
		g.get("phase") < PHASE.FREE_AGENCY
	);
};

const getUntradableReason = (p: PlayerWithoutKey) => {
	if (hasExpiredContract(p)) {
		return "Cannot trade expired contracts";
	}

	// Can't trade players who recently were signed or traded
	if (p.gamesUntilTradable > 0) {
		return `Cannot trade recently-acquired player for ${
			p.gamesUntilTradable
		} more ${timeBetweenGames(p.gamesUntilTradable)}`;
	}
	return undefined;
};

const isUntradable = (p: PlayerWithoutKey): Untradable => {
	const reason = g.get("godMode") ? undefined : getUntradableReason(p);
	return reason === undefined
		? { untradable: false }
		: { untradable: true, untradableMsg: reason };
};

export default isUntradable;
