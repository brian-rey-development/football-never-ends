import type {
	BoardEntry,
	BoardProspect,
	BoardTag,
	BoardTier,
	DraftBoardView,
} from "../../../common/draftBoard.ts";
import { TIERS_MAX } from "../../../common/draftBoard.ts";
import { copy, fill } from "../../copy.ts";

export type BoardState = { tiers: BoardTier[]; entries: BoardEntry[] };

export type Drop =
	| { kind: "tier"; tier: number }
	| { kind: "entry"; pid: number };

export { TIER_NAME_MAX, TIERS_MAX } from "../../../common/draftBoard.ts";

const FIRST = 0;

export const defaultTierName = (index: number) =>
	fill(copy.draftBoard.board.tierName, { number: index + 1 });

export const tierName = (tier: BoardTier, index: number) =>
	tier.name || defaultTierName(index);

const tierOrder = (tiers: BoardTier[]) =>
	new Map(tiers.map((tier, index) => [tier.id, index]));

// Entries always sit in tier order, so a player's rank is just their place in the list
const normalize = ({ tiers, entries }: BoardState): BoardState => {
	const order = tierOrder(tiers);
	return {
		tiers,
		entries: entries.toSorted(
			(a, b) => (order.get(a.tier) ?? FIRST) - (order.get(b.tier) ?? FIRST),
		),
	};
};

export const stateOf = (view: DraftBoardView): BoardState =>
	normalize({
		tiers: view.tiers,
		entries: view.ranked.map(({ pid, tier, tag }) =>
			tag ? { pid, tier, tag } : { pid, tier },
		),
	});

export const prospectsOf = (view: DraftBoardView) =>
	new Map<number, BoardProspect>(
		[...view.ranked.map((row) => row.prospect), ...view.unranked].map((p) => [
			p.pid,
			p,
		]),
	);
const moveOnto = (state: BoardState, moved: BoardEntry, overPid: number) => {
	const from = state.entries.indexOf(moved);
	const to = state.entries.findIndex((e) => e.pid === overPid);
	const over = state.entries[to];
	if (!over || from === to) {
		return state;
	}
	const next = state.entries.filter((e) => e !== moved);
	next.splice(to, 0, { ...moved, tier: over.tier });
	return { ...state, entries: next };
};

const moveToTier = (state: BoardState, moved: BoardEntry, tier: number) => {
	const order = tierOrder(state.tiers);
	const target = order.get(tier);
	if (target === undefined) {
		return state;
	}
	const rest = state.entries.filter((e) => e !== moved);
	const at = rest.findIndex((e) => (order.get(e.tier) ?? FIRST) >= target);
	const next = [...rest];
	next.splice(at < 0 ? rest.length : at, 0, { ...moved, tier });
	return { ...state, entries: next };
};

export const moveEntry = (
	state: BoardState,
	pid: number,
	drop: Drop,
): BoardState => {
	const moved = state.entries.find((e) => e.pid === pid);
	if (!moved) {
		return state;
	}
	return drop.kind === "entry"
		? moveOnto(state, moved, drop.pid)
		: moveToTier(state, moved, drop.tier);
};

export const renameTier = (
	state: BoardState,
	id: number,
	name: string,
): BoardState => ({
	...state,
	tiers: state.tiers.map((t) => (t.id === id ? { ...t, name } : t)),
});

export const addTier = (state: BoardState): BoardState => {
	if (state.tiers.length >= TIERS_MAX) {
		return state;
	}
	const id = Math.max(-1, ...state.tiers.map((t) => t.id)) + 1;
	return { ...state, tiers: [...state.tiers, { id, name: "" }] };
};

// Its players join the tier above, or the tier below when it is the first, and at least one tier always stays
export const removeTier = (state: BoardState, id: number): BoardState => {
	const index = state.tiers.findIndex((t) => t.id === id);
	const receiver = state.tiers[index > 0 ? index - 1 : 1];
	if (index < 0 || state.tiers.length <= 1 || !receiver) {
		return state;
	}
	return normalize({
		tiers: state.tiers.filter((t) => t.id !== id),
		entries: state.entries.map((e) =>
			e.tier === id ? { ...e, tier: receiver.id } : e,
		),
	});
};

// A new player ranks last, so they join the last tier that has players, or the first tier of an empty board
const addEntry = (state: BoardState, pid: number): BoardState => {
	const lastUsed = state.entries.at(-1)?.tier ?? state.tiers[FIRST]?.id;
	if (lastUsed === undefined || state.entries.some((e) => e.pid === pid)) {
		return state;
	}
	return { ...state, entries: [...state.entries, { pid, tier: lastUsed }] };
};

export const removeEntry = (state: BoardState, pid: number): BoardState => ({
	...state,
	entries: state.entries.filter((e) => e.pid !== pid),
});

export const setTag = (
	state: BoardState,
	pid: number,
	tag: BoardTag | undefined,
): BoardState => ({
	...state,
	entries: state.entries.map((e) => {
		if (e.pid !== pid) {
			return e;
		}
		return tag ? { ...e, tag } : { pid: e.pid, tier: e.tier };
	}),
});

export type TierSection = {
	tier: BoardTier;
	name: string;
	index: number;
	// Every player in the tier, while rows holds only those on the page shown
	size: number;
	rows: { entry: BoardEntry; rank: number }[];
};

export const sectionsOf = ({ tiers, entries }: BoardState): TierSection[] =>
	tiers.map((tier, index) => {
		const rows = entries.flatMap((entry, i) =>
			entry.tier === tier.id ? [{ entry, rank: i + 1 }] : [],
		);
		return {
			tier,
			name: tierName(tier, index),
			index,
			size: rows.length,
			rows,
		};
	});

export type RankWindow = { from: number; to: number };

// The tiers with a row on this page. An empty tier sits where its players would start, so it shows on the page that reaches that rank and stays a drop target
export const pageSections = (
	sections: TierSection[],
	{ from, to }: RankWindow,
): TierSection[] => {
	let before = 0;
	return sections.flatMap((section) => {
		const at = before + 1;
		before += section.rows.length;
		if (section.rows.length === 0) {
			return at >= from && at <= to + 1 ? [section] : [];
		}
		const rows = section.rows.filter(
			(row) => row.rank >= from && row.rank <= to,
		);
		return rows.length > 0 ? [{ ...section, rows }] : [];
	});
};

const TIER_PREFIX = "tier:";
const TIER_END_PREFIX = "tierEnd:";
const POOL_PREFIX = "pool:";

export const tierDropId = (tier: number) => `${TIER_PREFIX}${tier}`;

// The empty row of a tier is a second place to drop into it, and two drop targets cannot share an id
export const tierEndDropId = (tier: number) => `${TIER_END_PREFIX}${tier}`;

export const poolDragId = (pid: number) => `${POOL_PREFIX}${pid}`;

export const poolPidOf = (dragId: string) =>
	dragId.startsWith(POOL_PREFIX)
		? Number(dragId.slice(POOL_PREFIX.length))
		: undefined;

export const dropOf = (overId: string): Drop => {
	const prefix = [TIER_PREFIX, TIER_END_PREFIX].find((p) =>
		overId.startsWith(p),
	);
	return prefix
		? { kind: "tier", tier: Number(overId.slice(prefix.length)) }
		: { kind: "entry", pid: Number(overId) };
};

export const addEntries = (state: BoardState, pids: number[]): BoardState =>
	pids.reduce(addEntry, state);

// A player dragged in from the pool lands where he is dropped
export const dropFromPool = (
	state: BoardState,
	pid: number,
	drop: Drop,
): BoardState => moveEntry(addEntry(state, pid), pid, drop);

// Picking a tier from a list puts the player at the end of it, the way a new name joins a list
export const assignTier = (
	state: BoardState,
	pid: number,
	tier: number,
): BoardState => {
	const order = tierOrder(state.tiers);
	const target = order.get(tier);
	if (target === undefined) {
		return state;
	}
	const current = state.entries.find((e) => e.pid === pid);
	const rest = state.entries.filter((e) => e.pid !== pid);
	const at = rest.findIndex((e) => (order.get(e.tier) ?? FIRST) > target);
	const next = [...rest];
	next.splice(at < 0 ? rest.length : at, 0, { ...current, pid, tier });
	return { ...state, entries: next };
};

// Positive when the user ranks a player higher than the league's public order does
export const differenceOf = (rank: number, publicRank: number) =>
	publicRank - rank;

// Puts a removed entry back at its old place, or at the end of the board when its tier is gone since
export const restoreEntry = (
	state: BoardState,
	entry: BoardEntry,
	at: number,
): BoardState => {
	if (state.entries.some((e) => e.pid === entry.pid)) {
		return state;
	}
	if (!state.tiers.some((t) => t.id === entry.tier)) {
		return addEntries(state, [entry.pid]);
	}
	const next = [...state.entries];
	next.splice(Math.min(at, next.length), 0, entry);
	return normalize({ ...state, entries: next });
};

export const removeEntries = (state: BoardState, pids: number[]) => ({
	...state,
	entries: state.entries.filter((e) => !pids.includes(e.pid)),
});

export type Coverage = { pos: string; count: number; need: boolean };

// Every position, so one with nobody on the board still shows at 0. Only prospects still available count, so a drafted one stops covering his position
export const coverageOf = (
	state: BoardState,
	prospects: Map<number, BoardProspect>,
	positions: readonly string[],
	needs: readonly string[],
): Coverage[] => {
	const counts = new Map<string, number>();
	for (const entry of state.entries) {
		const p = prospects.get(entry.pid);
		if (p && p.drafted === undefined) {
			counts.set(p.pos, (counts.get(p.pos) ?? 0) + 1);
		}
	}
	return positions.map((pos) => ({
		pos,
		count: counts.get(pos) ?? 0,
		need: needs.includes(pos),
	}));
};

export type Confidence = "high" | "moderate" | "low";

// A scouted range spans 90% of the scouts' belief, so its width is about 3.3 standard deviations. The cuts match the scouting reports: high up to 1.5 points of deviation, moderate up to 3
const HIGH_MAX_WIDTH = 5;
const MODERATE_MAX_WIDTH = 10;

export const confidenceOf = ({
	lo,
	hi,
}: {
	lo: number;
	hi: number;
}): Confidence => {
	const width = hi - lo;
	if (width <= HIGH_MAX_WIDTH) {
		return "high";
	}
	return width <= MODERATE_MAX_WIDTH ? "moderate" : "low";
};

const DOMAIN_FLOOR = 40;
const DOMAIN_STEP = 10;
const RATING_MAX = 100;

// The scale an estimate is drawn on starts at 40, or lower when the scouts' range reaches below it
export const estimateDomain = (lo: number) =>
	[
		Math.min(DOMAIN_FLOOR, Math.floor(lo / DOMAIN_STEP) * DOMAIN_STEP),
		RATING_MAX,
	] as const;

export const ticksOf = ([from, to]: readonly [number, number]) =>
	Array.from(
		{ length: (to - from) / DOMAIN_STEP + 1 },
		(_, i) => from + i * DOMAIN_STEP,
	);
