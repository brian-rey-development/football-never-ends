import { PHASE } from "../../../../common/constants.ts";
import type { FlatContractInfo } from "../../../../common/types/contract.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { Player } from "../../../../common/types/player.ts";
import g from "../../../util/g.ts";
import { signingFacts, teamFacts, type PlayerLine } from "./facts.ts";
import { speak } from "./speak.ts";
import { currentGms, gmForTid, markNow } from "../kernel/store.ts";
import { loadTeamContext, type TeamContext } from "./teamContext.ts";

type SigningInput = {
	p: Player;
	tid: number;
	contract: FlatContractInfo;
	eid: number;
	score: number;
	phase: Phase;
};

// A contract signed up to the playoffs covers the season in progress as well
const contractYears = (contract: FlatContractInfo, phase: Phase) =>
	contract.exp - g.get("season") + (phase <= PHASE.PLAYOFFS ? 1 : 0);

const playerLine = (p: Player, season: number) => {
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

const signingSpeech = (
	i: SigningInput,
	eid: number,
	ctx: TeamContext,
	player: PlayerLine,
) =>
	speak({
		eid,
		occasion: "signing",
		facts: {
			...teamFacts(ctx),
			...signingFacts({
				player,
				contractYears: contractYears(i.contract, i.phase),
			}),
		},
		salt: [ctx.season, i.eid],
		week: ctx.week,
		eventEid: i.eid,
	});

export const onSigning = async (i: SigningInput) => {
	if (i.score <= 0 || i.contract.rookie) {
		return;
	}
	const gm = gmForTid(await currentGms(), i.tid, await markNow(i.eid));
	const ctx = await loadTeamContext(i.tid, i.phase);
	const player = ctx === undefined ? undefined : playerLine(i.p, ctx.season);
	if (gm !== undefined && ctx !== undefined && player !== undefined) {
		await signingSpeech(i, gm.eid, ctx, player);
	}
};
