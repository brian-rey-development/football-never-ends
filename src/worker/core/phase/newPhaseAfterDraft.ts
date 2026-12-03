import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import { runHook } from "../executive/index.ts";
import genPicks from "../draft/genPicks.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

const deleteOldDraftPicks = async () => {
	const draftPicks = await idb.cache.draftPicks.getAll();
	for (const dp of draftPicks) {
		if (typeof dp.season !== "number" || dp.season <= g.get("season")) {
			await idb.cache.draftPicks.delete(dp.dpid);
		}
	}
};

const newPhaseAfterDraft = async (): Promise<PhaseReturn> => {
	// In case some weird situation results in games still in the schedule, clear them
	await idb.cache.schedule.clear();

	await genPicks({ afterDraft: true });
	await deleteOldDraftPicks();

	// Already set in afterPicks, but do again just to be sure
	await setGameAttributes({ numDraftPicksCurrent: undefined });

	await runHook("onDraftComplete");

	return { updateEvents: ["playerMovement"] };
};

export default newPhaseAfterDraft;
