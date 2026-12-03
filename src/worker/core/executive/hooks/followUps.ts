import type {
	Executive,
	ExecutiveMemory,
	MemoryFollowUp,
} from "../../../../common/executiveTypes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { Player } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import { recordMemory } from "../kernel/memory.ts";
import { injuryPhrase } from "./facts.ts";
import { updateExecutive } from "../kernel/store.ts";
import { loadTeamContext } from "./teamContext.ts";
import { setWatch } from "./watch.ts";
import {
	INJURY_INTENSITY,
	INJURY_VALENCE,
	OUTPERFORM_INTENSITY,
	OUTPERFORM_MIN_GAIN,
	OUTPERFORM_VALENCE,
	SERIOUS_INJURY_GAMES,
} from "./tuning.ts";
import { openTenureOf } from "../kernel/tenure.ts";

export const isSeriousInjury = (p: { injury: { gamesRemaining: number } }) =>
	p.injury.gamesRemaining >= SERIOUS_INJURY_GAMES;

export const isOutperforming = (baselineOvr: number, ovrNow: number) =>
	ovrNow - baselineOvr >= OUTPERFORM_MIN_GAIN;

type Resolution = { memory: ExecutiveMemory; add: ExecutiveMemory[] };

type FollowInput = {
	memory: ExecutiveMemory;
	gmTid: number;
	players: ReadonlyMap<number, Player>;
	season: number;
	phase: Phase;
	week: number;
	// The first regular-season day of the season, when ratings have developed
	firstDay: boolean;
};

const memoryOf = (
	i: FollowInput,
	kind: ExecutiveMemory["kind"],
	rest: Partial<ExecutiveMemory>,
): ExecutiveMemory =>
	({
		kind,
		season: i.season,
		week: i.week,
		pids: [],
		dpids: [],
		...(i.memory.eventEid === undefined ? {} : { eventEid: i.memory.eventEid }),
		...rest,
	}) as ExecutiveMemory;

const injuryFound = (i: FollowInput) =>
	i.memory.pids
		.map((pid) => i.players.get(pid))
		.find(
			(p): p is Player =>
				p !== undefined && p.tid === i.gmTid && isSeriousInjury(p),
		);

const withFollow = (
	memory: ExecutiveMemory,
	follow: MemoryFollowUp | undefined,
): ExecutiveMemory => {
	const { follow: _old, ...rest } = memory;
	return follow === undefined ? rest : { ...rest, follow };
};

const nextWatch = (follow: MemoryFollowUp, weeksLeft: number) =>
	weeksLeft === 0 && follow.sent.length === 0
		? undefined
		: { ...follow, weeksLeft };

const watchInjuries = (i: FollowInput): Resolution => {
	const follow = i.memory.follow!;
	const hurt = injuryFound(i);
	if (hurt === undefined) {
		const weeksLeft = Math.max(0, follow.weeksLeft - 1);
		return {
			memory: withFollow(i.memory, nextWatch(follow, weeksLeft)),
			add: [],
		};
	}
	const injury = memoryOf(i, "injuredAfterTrade", {
		intensity: INJURY_INTENSITY,
		valence: INJURY_VALENCE,
		pids: [hurt.pid],
		aftermath: injuryPhrase(hurt.injury.type),
	});
	return { memory: withFollow(i.memory, nextWatch(follow, 0)), add: [injury] };
};

const outperformers = (i: FollowInput) =>
	i.memory.follow!.sent.filter((sent) => {
		const ovr = i.players.get(sent.pid)?.ratings.at(-1)?.ovr;
		return ovr !== undefined && isOutperforming(sent.ovr, ovr);
	});

const checkOutperformance = (i: FollowInput): Resolution => {
	const pids = outperformers(i).map((sent) => sent.pid);
	const add =
		pids.length === 0
			? []
			: [
					memoryOf(i, "outperformedAfterTrade", {
						intensity: OUTPERFORM_INTENSITY,
						valence: OUTPERFORM_VALENCE,
						pids,
					}),
				];
	return { memory: withFollow(i.memory, undefined), add };
};

export const resolveFollowUps = (i: FollowInput): Resolution => {
	const follow = i.memory.follow;
	if (follow === undefined) {
		return { memory: i.memory, add: [] };
	}
	if (i.firstDay && i.season > i.memory.season) {
		return checkOutperformance(i);
	}
	return follow.weeksLeft > 0
		? watchInjuries(i)
		: { memory: i.memory, add: [] };
};

const followedPids = (gm: Executive) =>
	gm.memories.flatMap((m) =>
		m.follow === undefined
			? []
			: [...m.pids, ...m.follow.sent.map((s) => s.pid)],
	);

const loadPlayers = async (pids: readonly number[]) => {
	const players = new Map<number, Player>();
	for (const pid of new Set(pids)) {
		const p = await idb.cache.players.get(pid);
		if (p !== undefined) {
			players.set(pid, p);
		}
	}
	return players;
};

const apply = (
	gm: Executive,
	extra: Omit<FollowInput, "memory">,
): Executive => {
	const clock = { season: extra.season, week: extra.week };
	const added: ExecutiveMemory[] = [];
	const resolved = gm.memories.map((memory) => {
		const out = resolveFollowUps({ ...extra, memory });
		added.push(...out.add);
		return out.memory;
	});
	const memories = added.reduce(
		(all, memory) => recordMemory(all, memory, clock),
		resolved,
	);
	return { ...gm, memories };
};

const resolveFor = async (gm: Executive, firstDay: boolean) => {
	const tid = openTenureOf(gm)?.tid;
	const ctx = tid === undefined ? undefined : await loadTeamContext(tid);
	if (tid === undefined || ctx === undefined) {
		return;
	}
	const players = await loadPlayers(followedPids(gm));
	await updateExecutive(gm.eid, (row) =>
		apply(row, {
			gmTid: tid,
			players,
			season: ctx.season,
			phase: ctx.phase,
			week: ctx.week,
			firstDay,
		}),
	);
};

export const hasFollowUp = (gm: Executive) =>
	gm.memories.some((m) => m.follow !== undefined);

// Only called when a follow-up may be due. It ends by telling the watch
// whether any is left, so the next game day can skip the read entirely.
export const runFollowUps = async (
	gms: readonly Executive[],
	firstDay: boolean,
) => {
	for (const gm of gms.filter(hasFollowUp)) {
		await resolveFor(gm, firstDay);
	}
	const after = await idb.cache.executives.getAll();
	setWatch(after.some(hasFollowUp));
};
