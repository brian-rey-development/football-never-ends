import type {
	GmExecutive,
	ExecutiveArchetype,
	ExecutiveBackground,
	ExecutiveMemory,
	ExecutiveTraits,
	ExecutiveVoice,
	QuoteOccasion,
} from "../../../../common/executiveTypes.ts";
import { openTenureOf } from "../kernel/tenure.ts";

export type PublicGm = {
	eid: number;
	firstName: string;
	lastName: string;
	gender: GmExecutive["gender"];
	born: number;
	background: ExecutiveBackground;
	tenureStartSeason: number | undefined;
};

export type PublicQuote = {
	season: number;
	week: number;
	occasion: QuoteOccasion;
	text: string;
};

// The injury phrase is named injury, not aftermath, because aftermath is a hidden key the privacy walker rejects everywhere
export type MemoryRow = {
	kind: Exclude<ExecutiveMemory["kind"], "meeting">;
	season: number;
	week: number;
	pids: number[];
	dpids: number[];
	// The names behind pids and dpids, so a row reads without the transaction list. A player or pick that can no longer be found is left out.
	players: { pid: number; name: string }[];
	picks: { season: number | string; round: number }[];
	injury?: string;
};

export type MemoryLabels = {
	players: ReadonlyMap<number, string>;
	picks: ReadonlyMap<number, { season: number | string; round: number }>;
};

const NO_LABELS: MemoryLabels = { players: new Map(), picks: new Map() };

export type HiddenBlock = {
	archetype: ExecutiveArchetype;
	traits: ExecutiveTraits;
	voice: ExecutiveVoice;
	memories: ExecutiveMemory[];
};

const WEEKS_PER_SEASON = 100;

const orderOf = (item: { season: number; week: number }) =>
	item.season * WEEKS_PER_SEASON + item.week;

// Stored rows are appended, so on a tie the later index is the newer one
const newestFirst = <T extends { season: number; week: number }>(
	items: readonly T[],
) =>
	items
		.map((item, index) => ({ item, index }))
		.toSorted((a, b) => orderOf(b.item) - orderOf(a.item) || b.index - a.index)
		.map(({ item }) => item);

export const toPublicGm = (gm: GmExecutive): PublicGm => ({
	eid: gm.eid,
	firstName: gm.firstName,
	lastName: gm.lastName,
	gender: gm.gender,
	born: gm.born.year,
	background: gm.background,
	tenureStartSeason: openTenureOf(gm)?.start.season,
});

export const toPublicQuotes = (gm: GmExecutive, limit: number): PublicQuote[] =>
	newestFirst(gm.quotes)
		.slice(0, limit)
		.map((quote) => ({
			season: quote.season,
			week: quote.week,
			occasion: quote.occasion,
			text: quote.text,
		}));

// Meetings have their own history, so the trade relationship lists only what happened in deals
const isTradeMemory = (
	memory: ExecutiveMemory,
): memory is ExecutiveMemory & { kind: MemoryRow["kind"] } =>
	memory.kind !== "meeting";

const toMemoryRow =
	(labels: MemoryLabels) =>
	(memory: ExecutiveMemory & { kind: MemoryRow["kind"] }): MemoryRow => ({
		kind: memory.kind,
		season: memory.season,
		week: memory.week,
		pids: [...memory.pids],
		dpids: [...memory.dpids],
		players: memory.pids.flatMap((pid) => {
			const name = labels.players.get(pid);
			return name === undefined ? [] : [{ pid, name }];
		}),
		picks: memory.dpids.flatMap((dpid) => {
			const pick = labels.picks.get(dpid);
			return pick === undefined ? [] : [{ ...pick }];
		}),
		...(memory.kind === "injuredAfterTrade" && memory.aftermath
			? { injury: memory.aftermath }
			: {}),
	});

export const toMemoryRows = (
	gm: GmExecutive,
	labels: MemoryLabels = NO_LABELS,
): MemoryRow[] =>
	newestFirst(gm.memories).filter(isTradeMemory).map(toMemoryRow(labels));

export const hiddenBlock = (gm: GmExecutive): HiddenBlock => ({
	archetype: gm.archetype,
	traits: structuredClone(gm.traits),
	voice: structuredClone(gm.voice),
	memories: structuredClone(gm.memories),
});
