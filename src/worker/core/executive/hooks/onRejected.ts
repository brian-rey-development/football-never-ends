import type { ExecutiveMemory } from "../../../../common/executiveTypes.ts";
import { recordMemory } from "../kernel/memory.ts";
import {
	currentGms,
	gmForTid,
	markNow,
	updateExecutive,
} from "../kernel/store.ts";
import { loadTeamContext } from "./teamContext.ts";
import {
	CLOSE_CALL_INTENSITY,
	DV_FOR_FULL_VALENCE,
	INSULT_INTENSITY,
	INSULTING_DV,
} from "./tuning.ts";

const rejectionMemory = (
	dv: number,
	clock: { season: number; week: number },
): ExecutiveMemory => ({
	kind: "rejectedOffer",
	...clock,
	intensity: dv <= INSULTING_DV ? INSULT_INTENSITY : CLOSE_CALL_INTENSITY,
	valence: Math.max(-1, dv / DV_FOR_FULL_VALENCE),
	pids: [],
	dpids: [],
});

export const onTradeRejected = async (i: { aiTid: number; dv: number }) => {
	const gm = gmForTid(await currentGms(), i.aiTid, await markNow());
	const ctx = await loadTeamContext(i.aiTid);
	if (gm === undefined || ctx === undefined) {
		return;
	}
	const clock = { season: ctx.season, week: ctx.week };
	const memory = rejectionMemory(i.dv, clock);
	await updateExecutive(gm.eid, (row) => ({
		...row,
		memories: recordMemory(row.memories, memory, clock),
	}));
};
