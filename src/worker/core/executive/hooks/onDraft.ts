import { PHASE } from "../../../../common/constants.ts";
import type { Executive } from "../../../../common/executiveTypes.ts";
import type { Player } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { draftFacts, teamFacts } from "./facts.ts";
import { safely } from "./safely.ts";
import { speak } from "./speak.ts";
import { currentGms } from "../kernel/store.ts";
import { loadTeamContext } from "./teamContext.ts";
import { openTenureOf } from "../kernel/tenure.ts";

type Draftee = { p: Player; pickNum: number };

const openTid = (gm: Executive) => openTenureOf(gm)?.tid;

const pickNumOf = (p: Player, season: number) => {
	for (const t of p.transactions ?? []) {
		if (t.type === "draft" && t.season === season) {
			return t.pickNum;
		}
	}
	return undefined;
};

const draftedBy = (roster: readonly Player[], tid: number, season: number) =>
	roster
		.filter((p) => p.draft.year === season && p.draft.tid === tid)
		.map((p): Draftee | undefined => {
			const pickNum = pickNumOf(p, season);
			return pickNum === undefined ? undefined : { p, pickNum };
		})
		.filter((d): d is Draftee => d !== undefined);

const earliest = (draftees: readonly Draftee[]) =>
	draftees.toSorted((a, b) => a.pickNum - b.pickNum)[0];

const bestPick = async (tid: number, season: number) =>
	earliest(
		draftedBy(
			await idb.cache.players.indexGetAll("playersByTid", tid),
			tid,
			season,
		),
	);

const pickLine = ({ p }: Draftee, season: number) => {
	const rating = p.ratings.at(-1);
	return rating === undefined
		? undefined
		: {
				firstName: p.firstName,
				lastName: p.lastName,
				pos: rating.pos,
				age: season - p.born.year,
			};
};

const draftSpeech = async (gm: Executive, tid: number, season: number) => {
	const best = await bestPick(tid, season);
	const ctx = await loadTeamContext(tid, PHASE.AFTER_DRAFT);
	const player = best === undefined ? undefined : pickLine(best, season);
	if (best === undefined || ctx === undefined || player === undefined) {
		return;
	}
	const round = best.p.draft.round;
	const picked = draftFacts({
		player,
		round,
		pickNumber: best.pickNum,
		season,
	});
	await speak({
		eid: gm.eid,
		occasion: "draftNight",
		facts: { ...teamFacts(ctx), ...picked },
		salt: [season],
		week: ctx.week,
	});
};

const draftQuote = async (gm: Executive) => {
	const tid = openTid(gm);
	if (tid !== undefined) {
		await draftSpeech(gm, tid, g.get("season"));
	}
};

export const onDraftComplete = async () => {
	for (const gm of await currentGms()) {
		await safely("draft quote", () => draftQuote(gm));
	}
};
