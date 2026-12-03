import { PHASE } from "../../../../common/constants.ts";
import type {
	EventBBGM,
	EventBBGMWithoutKey,
} from "../../../../common/types/events.ts";
import type {
	GmExecutive,
	ExecutiveTenure,
	TenureMark,
} from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { Player } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import { createContract } from "../../contract/index.ts";
import { resetCache } from "../../../../test/helpers.ts";
import { NEUTRAL_TRAITS } from "../kernel/traits.ts";
import generate from "../../player/generate.ts";

export const KIT_SEASON = 2016;
const KIT_OTHER_TID = 0;

export const markAt = (season: number, phase: Phase): TenureMark => ({
	season,
	phase,
});

export const makeKitGm = (
	eid: number,
	tenures: ExecutiveTenure[],
): GmExecutive => ({
	eid,
	role: "gm",
	firstName: "Test",
	lastName: `Gm${eid}`,
	gender: "male",
	born: { year: 1970 },
	background: "analytics",
	archetype: "gambler",
	traits: NEUTRAL_TRAITS,
	voice: {
		sentenceParts: 1,
		formality: 0.5,
		bluntness: 0.5,
		tics: [],
		ticRate: 0.25,
	},
	tenures,
	memories: [],
	quotes: [],
});

type PlayerOptions = {
	pid: number;
	tid: number;
	age?: number;
	pos?: string;
	transactions?: NonNullable<Player["transactions"]>;
};

export const makeKitPlayer = ({
	pid,
	tid,
	age = 25,
	pos = "WR",
	transactions,
}: PlayerOptions): Player => {
	const p = generate(tid, age, KIT_SEASON - 3, true);
	p.ratings.at(-1)!.pos = pos;
	delete p.contractDemand;
	p.contracts = [
		createContract({
			contract: { amount: 10_000, exp: KIT_SEASON + 1 },
			start: KIT_SEASON,
			type: "unknown",
		}),
	];
	p.transactions = transactions;
	return { ...p, pid };
};

const asset = (p: Player) => ({
	pid: p.pid,
	name: `${p.firstName} ${p.lastName}`,
	contract: { amount: 1, exp: KIT_SEASON },
	ratingsIndex: p.ratings.length - 1,
	statsIndex: 0,
});

export const kitTradeEvent = (
	tids: [number, number],
	received: Player[],
	sent: Player[],
	season = KIT_SEASON,
	phase: Phase = PHASE.REGULAR_SEASON,
): EventBBGMWithoutKey =>
	({
		type: "trade",
		pids: [...received, ...sent].map((p) => p.pid),
		dpids: [],
		tids,
		season,
		phase,
		teams: [{ assets: sent.map(asset) }, { assets: received.map(asset) }],
	}) as EventBBGMWithoutKey;

export const kitSigningEvent = (
	tid: number,
	p: Player,
	season: number,
	phase: Phase,
): EventBBGMWithoutKey => ({
	type: "freeAgent",
	pids: [p.pid],
	tids: [tid],
	season,
	phase,
	contract: { amount: 1000, exp: season + 1 },
});

export const kitReSignEvent = (
	tid: number,
	p: Player,
	season: number,
): EventBBGMWithoutKey => ({
	type: "reSigned",
	pids: [p.pid],
	tids: [tid],
	season,
	phase: PHASE.RESIGN_PLAYERS,
	contract: { amount: 1000, exp: season + 2 },
});

export const kitDraftEvent = (
	tid: number,
	p: Player,
	season: number,
): EventBBGMWithoutKey => ({
	type: "draft",
	text: "A pick",
	pids: [p.pid],
	tids: [tid],
	season,
});

export const kitOtherTid = KIT_OTHER_TID;

let nextKitEid = 1000;

export const setupKit = async (
	players: Player[],
	events: EventBBGMWithoutKey[],
) => {
	await resetCache({ players });
	for (const event of events) {
		await idb.cache.events.add({ ...event, eid: nextKitEid++ } as EventBBGM);
	}
};
