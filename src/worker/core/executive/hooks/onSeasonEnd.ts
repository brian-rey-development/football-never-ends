import { PHASE } from "../../../../common/constants.ts";
import type { Executive } from "../../../../common/executiveTypes.ts";
import g from "../../../util/g.ts";
import { teamFacts } from "./facts.ts";
import { safely } from "./safely.ts";
import { speak } from "./speak.ts";
import { currentGms } from "../kernel/store.ts";
import { loadTeamContext, recordOf, type TeamContext } from "./teamContext.ts";
import { openTenureOf } from "../kernel/tenure.ts";

const seasonEndFacts = async (ctx: TeamContext) => {
	const lastSeason = await recordOf(ctx.tid, ctx.season - 1);
	return teamFacts({
		phase: PHASE.DRAFT_LOTTERY,
		season: ctx.season,
		region: ctx.region,
		current: ctx.current,
		...(lastSeason === undefined ? {} : { lastSeason }),
		final: true,
	});
};

const seasonEndQuote = async (gm: Executive) => {
	const tid = openTenureOf(gm)?.tid;
	const ctx =
		tid === undefined
			? undefined
			: await loadTeamContext(tid, PHASE.DRAFT_LOTTERY);
	if (ctx?.current === undefined) {
		return;
	}
	await speak({
		eid: gm.eid,
		occasion: "seasonEnd",
		facts: await seasonEndFacts(ctx),
		salt: [g.get("season")],
		week: ctx.week,
	});
};

export const onSeasonEnd = async () => {
	for (const gm of await currentGms()) {
		await safely("season end quote", () => seasonEndQuote(gm));
	}
};
