import g from "../../util/g.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import { PHASE } from "../../../common/constants.ts";
import ensureEnoughPlayers from "../freeAgents/ensureEnoughPlayers.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

// By the time this is called, advanceToPlayerProtection has done all the hard work. Might want to move some of that here eventually, the hard part is that it does validation and sends errors back to the UI, so might as well write to the database right after that.
const newPhaseExpansionDraft = async (): Promise<PhaseReturn> => {
	await setGameAttributes({
		nextPhase: g.get("phase"),
	});

	// If this is before the season, make sure to call ensureEnoughPlayers, otherwise might not be enough. If it's after the season, this is not necessary because it'll be called before free agency, which will be more accurate cause it'll take into account retirement and the draft.
	if (g.get("phase") <= PHASE.PLAYOFFS) {
		await ensureEnoughPlayers();
	}

	return {};
};

export default newPhaseExpansionDraft;
