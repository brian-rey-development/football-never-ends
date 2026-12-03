import type { ExecutiveMemory } from "../../../../common/executiveTypes.ts";

// weekIndex units, one season, so the half-life is one season
export const WEEK_INDEX_PER_SEASON = 100;
const MEMORY_HALF_LIFE = WEEK_INDEX_PER_SEASON;
export const MAX_MEMORIES = 30;
const PRUNE_BELOW = 0.02;
export const MIN_RELATIONSHIP_WEIGHT = 0.05;
const MAX_MEMORY_PIDS = 10;

export type MemoryClock = { season: number; week: number };

export const clockIndex = (clock: MemoryClock) =>
	clock.season * WEEK_INDEX_PER_SEASON + clock.week;

export const currentIntensity = (m: ExecutiveMemory, now: MemoryClock) => {
	const elapsed = Math.max(0, clockIndex(now) - clockIndex(m));
	return m.intensity * 0.5 ** (elapsed / MEMORY_HALF_LIFE);
};

const sameSign = (a: number, b: number) => Math.sign(a) === Math.sign(b);

const mergesWith = (incoming: ExecutiveMemory) => (m: ExecutiveMemory) =>
	m.kind === incoming.kind && sameSign(m.valence, incoming.valence);

const union = (a: readonly number[], b: readonly number[]) =>
	[...new Set([...a, ...b])].slice(0, MAX_MEMORY_PIDS);

// What a reinforcing memory takes from the incoming one when it has it
const carried = (existing: ExecutiveMemory, incoming: ExecutiveMemory) => {
	const { quoted: _quoted, ...rest } = existing;
	const keepQuoted = incoming.aftermath === undefined && existing.quoted;
	return {
		...rest,
		...(incoming.eventEid === undefined ? {} : { eventEid: incoming.eventEid }),
		...(incoming.follow === undefined ? {} : { follow: incoming.follow }),
		...(incoming.aftermath === undefined
			? {}
			: { aftermath: incoming.aftermath }),
		...(keepQuoted ? { quoted: true as const } : {}),
	};
};

const reinforce = (
	existing: ExecutiveMemory,
	incoming: ExecutiveMemory,
	now: MemoryClock,
): ExecutiveMemory => {
	const decayed = currentIntensity(existing, now);
	const weight = decayed + incoming.intensity;
	return {
		...carried(existing, incoming),
		season: now.season,
		week: now.week,
		intensity: decayed + incoming.intensity * (1 - decayed),
		valence:
			(existing.valence * decayed + incoming.valence * incoming.intensity) /
			weight,
		pids: union(existing.pids, incoming.pids),
		dpids: union(existing.dpids, incoming.dpids),
	};
};

// Trades and meetings each stay a row of their own, because the history lists them one by one
const staysSeparate = (kind: ExecutiveMemory["kind"]) =>
	kind === "trade" || kind === "meeting";

const merged = (
	memories: readonly ExecutiveMemory[],
	incoming: ExecutiveMemory,
	now: MemoryClock,
) => {
	const index = staysSeparate(incoming.kind)
		? -1
		: memories.findIndex(mergesWith(incoming));
	if (index < 0) {
		return [...memories, incoming];
	}
	return memories.map((m, i) =>
		i === index ? reinforce(m, incoming, now) : m,
	);
};

const strongest = (memories: readonly ExecutiveMemory[], now: MemoryClock) => {
	const alive = memories.filter((m) => currentIntensity(m, now) >= PRUNE_BELOW);
	if (alive.length <= MAX_MEMORIES) {
		return alive;
	}
	const kept = new Set(
		alive
			.toSorted((a, b) => currentIntensity(b, now) - currentIntensity(a, now))
			.slice(0, MAX_MEMORIES),
	);
	return alive.filter((m) => kept.has(m));
};

export const recordMemory = (
	memories: readonly ExecutiveMemory[],
	incoming: ExecutiveMemory,
	now: MemoryClock,
): ExecutiveMemory[] => strongest(merged(memories, incoming, now), now);

export const removeTradeMemory = (
	memories: readonly ExecutiveMemory[],
	eventEid: number,
): ExecutiveMemory[] =>
	memories.filter((m) => !(m.kind === "trade" && m.eventEid === eventEid));

export const relationship = (
	memories: readonly ExecutiveMemory[],
	now: MemoryClock,
): number | undefined => {
	let weight = 0;
	let signed = 0;
	for (const m of memories) {
		const w = currentIntensity(m, now);
		weight += w;
		signed += w * m.valence;
	}
	return weight < MIN_RELATIONSHIP_WEIGHT ? undefined : signed / weight;
};
