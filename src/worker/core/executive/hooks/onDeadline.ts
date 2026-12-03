import { PHASE } from "../../../../common/constants.ts";
import type { Executive } from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { windowStart } from "./advanceDay.ts";
import { deadlineFacts, teamFacts } from "./facts.ts";
import { safely } from "./safely.ts";
import { speak } from "./speak.ts";
import { currentGms } from "../kernel/store.ts";
import { loadTeamContext } from "./teamContext.ts";
import { openTenureOf } from "../kernel/tenure.ts";

const tradedInWindow = async () => {
	const season = g.get("season");
	const from = windowStart(g.get("lid"), season) ?? 0;
	const tids = new Set<number>();
	for (const event of await idb.cache.events.getAll()) {
		if (
			event.type === "trade" &&
			event.season === season &&
			event.phase === PHASE.REGULAR_SEASON &&
			event.eid >= from
		) {
			event.tids?.forEach((tid) => tids.add(tid));
		}
	}
	return tids;
};

const rosterLines = async (tid: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", tid)).flatMap((p) => {
		const rating = p.ratings.at(-1);
		return rating === undefined ? [] : [{ pos: rating.pos, ovr: rating.ovr }];
	});

const deadlineQuote = async (gm: Executive, tid: number) => {
	const ctx = await loadTeamContext(tid, PHASE.AFTER_TRADE_DEADLINE);
	if (ctx === undefined) {
		return;
	}
	const roster = await rosterLines(tid);
	await speak({
		eid: gm.eid,
		occasion: "tradeDeadline",
		facts: { ...teamFacts(ctx), ...deadlineFacts({ roster }) },
		salt: [ctx.season],
		week: ctx.week,
	});
};

export const onTradeDeadline = async () => {
	const busy = await tradedInWindow();
	for (const gm of await currentGms()) {
		const tid = openTenureOf(gm)?.tid;
		if (tid !== undefined && !busy.has(tid)) {
			await safely("deadline quote", () => deadlineQuote(gm, tid));
		}
	}
};
