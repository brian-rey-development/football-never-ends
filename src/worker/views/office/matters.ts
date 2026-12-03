import { PHASE, PLAYER } from "../../../common/constants.ts";
import { rosterNeeds } from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import type { Matter, MatterKey } from "../../../common/officeTypes.ts";
import { getContractSummary } from "../../core/contract/index.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { startersAt } from "../footballProfile/estimates.ts";
import { userPositions } from "../footballMarket/index.ts";
import getPayroll from "../../core/team/getPayroll.ts";

const THOUSANDS_PER_MILLION = 1000;
const RECENT_MESSAGES = 10;
const NEEDS_NAMED = 3;

const when = (condition: boolean, matter: Matter): Matter[] =>
	condition ? [matter] : [];

const rosterSize = (players: Player[]): Matter[] => {
	const max = g.get("maxRosterSize");
	const min = g.get("minRosterSize");
	const count = players.length;
	return [
		...when(count > max, {
			key: "cut",
			values: { players: count, max },
			urgent: true,
			icon: "roster",
			link: ["roster"],
		}),
		...when(count < min, {
			key: "sign",
			values: { players: count, min },
			urgent: true,
			icon: "roster",
			link: ["free_agents"],
		}),
	];
};

const hardCap = async (tid: number): Promise<Matter[]> => {
	const over = (await getPayroll(tid)) - g.get("salaryCap");
	return when(g.get("salaryCapType") === "hard" && over > 0, {
		key: "cap",
		values: { over: helpers.formatCurrency(over / THOUSANDS_PER_MILLION, "M") },
		urgent: true,
		icon: "cap",
		link: ["team_finances"],
	});
};

const talks = async (tid: number): Promise<Matter[]> => {
	const count = (await idb.cache.negotiations.getAll()).filter(
		(n) => n.tid === tid,
	).length;
	const resigning = g.get("phase") === PHASE.RESIGN_PLAYERS;
	return when(count > 0, {
		key: resigning ? "reSign" : "talks",
		values: resigning ? { expiringPlayers: count } : { negotiations: count },
		urgent: resigning,
		icon: "talks",
		link: ["negotiation"],
	});
};

const expiring = (players: Player[]): Matter[] => {
	const season = g.get("season");
	const phase = g.get("phase");
	const count = players.filter(
		(p) => (getContractSummary(p)?.exp ?? Infinity) <= season,
	).length;
	return when(
		count > 0 && phase >= PHASE.PRESEASON && phase < PHASE.RESIGN_PLAYERS,
		{
			key: "expiring",
			values: { players: count },
			urgent: false,
			icon: "contracts",
			link: ["upcoming_free_agents"],
		},
	);
};

const picksThisDraft = async (tid: number) =>
	(await idb.cache.draftPicks.indexGetAll("draftPicksByTid", tid)).filter(
		(dp) => dp.season === g.get("season"),
	).length;

const draftNow = (picks: number): Matter => ({
	key: "draft",
	values: { picks },
	urgent: true,
	icon: "draft",
	link: ["draft"],
});

const draftPrep = (picks: number): Matter => ({
	key: "scout",
	values: { picks, season: g.get("season") },
	urgent: false,
	icon: "scouting",
	link: ["draft_scouting"],
});

const draft = async (tid: number): Promise<Matter[]> => {
	const phase = g.get("phase");
	const picks = await picksThisDraft(tid);
	return [
		...when(picks > 0 && phase === PHASE.DRAFT, draftNow(picks)),
		...when(
			picks > 0 && phase >= PHASE.PLAYOFFS && phase < PHASE.DRAFT,
			draftPrep(picks),
		),
	];
};

const inbox = async (): Promise<Matter[]> => {
	const messages = await idb.merged.messages.getAll({ limit: RECENT_MESSAGES });
	const unread = messages.filter((message) => !message.read).length;
	return when(unread > 0, {
		key: "inbox",
		values: { unreadMessages: unread },
		urgent: false,
		icon: "mail",
		link: ["inbox"],
	});
};

type InjuredStarter = { pos: string; p: Player };

const injuredMatter = (injured: InjuredStarter[]): Matter[] => {
	const first = injured[0];
	if (!first) {
		return [];
	}
	const { pos, p } = first;
	const abbrev = g.get("teamInfoCache")[p.tid]?.abbrev;
	const single = injured.length === 1;
	return [
		{
			key: single ? "depth" : "depthMany",
			values: single
				? { pos, player: `${p.firstName} ${p.lastName}` }
				: { injuredStarters: injured.length },
			urgent: true,
			icon: "depth",
			link: ["depth", `${abbrev}_${p.tid}`, pos],
		},
	];
};

// Only a depth chart the user sets by hand can leave an injured player starting
const depth = async (tid: number, players: Player[]): Promise<Matter[]> => {
	const t = await idb.cache.teams.get(tid);
	if (!t?.depth || t.keepRosterSorted || !("QB" in t.depth)) {
		return [];
	}
	const byPid = new Map(players.map((p) => [p.pid, p]));
	const injured = Object.entries(t.depth)
		.filter(([pos]) => pos !== "KR" && pos !== "PR")
		.flatMap(([pos, pids]: [string, number[]]) =>
			pids
				.slice(0, startersAt(pos))
				.map((pid) => byPid.get(pid))
				.filter((p): p is Player => (p?.injury.gamesRemaining ?? 0) > 0)
				.map((p) => ({ pos, p })),
		);
	return injuredMatter(injured);
};

const freeAgentsAt = async (positions: readonly string[]) =>
	(
		await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT)
	).filter((p) => positions.includes(p.ratings.at(-1)?.pos ?? "")).length;

const needsKey = (count: number): MatterKey =>
	count === 1 ? "needsOne" : count > NEEDS_NAMED ? "needsMore" : "needsFew";

const needs = async (): Promise<Matter[]> => {
	const positions = rosterNeeds(await userPositions());
	if (positions.length === 0) {
		return [];
	}
	const available = await freeAgentsAt(positions);
	return [
		{
			key: needsKey(positions.length),
			values: {
				positions: positions.slice(0, NEEDS_NAMED).join(", "),
				more: positions.length - NEEDS_NAMED,
				freeAgents: available,
			},
			urgent: false,
			icon: "needs",
			link: ["free_agents"],
		},
	];
};

export const officeMatters = async (tid: number) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const parts = await Promise.all([
		rosterSize(players),
		hardCap(tid),
		depth(tid, players),
		talks(tid),
		draft(tid),
		needs(),
		expiring(players),
		inbox(),
	]);
	return parts.flat().toSorted((a, b) => Number(b.urgent) - Number(a.urgent));
};
