import { PHASE } from "../../../../common/constants.ts";
import g from "../../../util/g.ts";
import genPicks from "../../draft/genPicks.ts";
import getOrder from "../../draft/getOrder.ts";
import setGameAttributes from "../setGameAttributes.ts";

// Set numDraftPicksCurrent, for upgrading leagues
export const setNumDraftPicksCurrent = async () => {
	if (g.get("phase") !== PHASE.DRAFT) {
		return;
	}

	const currentDraftPicks = await getOrder();
	const draftNotStarted =
		currentDraftPicks.every((dp) => dp.round === 0) ||
		currentDraftPicks.some((dp) => dp.round === 1 && dp.pick === 1);
	const numDraftPicksCurrent = currentDraftPicks.length;
	if (draftNotStarted && numDraftPicksCurrent > 0) {
		await setGameAttributes({ numDraftPicksCurrent });
	}
};

export const genDraftPicks = () => genPicks();
