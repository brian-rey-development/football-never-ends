import type { View } from "@fne/contract";

export type DraftPickRow = View<"draftPicks">["draftPicks"][number];

export type Holding = { dp: DraftPickRow; held: boolean };

export type DraftYear = {
	season: DraftPickRow["season"];
	upcoming: boolean;
	rounds: Holding[][];
};

const seasonOrder = (season: DraftPickRow["season"]) =>
	typeof season === "number" ? season : -Infinity;

const pickOrder = (dp: DraftPickRow) =>
	dp.pick > 0 ? dp.pick : (dp.projectedPick ?? 0);

const nextDraft = (seasons: DraftPickRow["season"][]) =>
	seasons.find((season) => typeof season === "number");

const cell = (all: Holding[], season: DraftPickRow["season"], round: number) =>
	all
		.filter((h) => h.dp.season === season && h.dp.round === round)
		.toSorted((a, b) => pickOrder(a.dp) - pickOrder(b.dp));

// One row per draft, one cell per round, holding the team's picks and the ones it traded away in pick order. Only the next draft is upcoming, the earliest numbered one still holding picks
export const draftYears = (
	owned: DraftPickRow[],
	outgoing: DraftPickRow[],
): DraftYear[] => {
	const all: Holding[] = [
		...owned.map((dp) => ({ dp, held: true })),
		...outgoing.map((dp) => ({ dp, held: false })),
	];
	const seasons = [...new Set(all.map((h) => h.dp.season))].toSorted(
		(a, b) => seasonOrder(a) - seasonOrder(b),
	);
	const numRounds = Math.max(0, ...all.map((h) => h.dp.round));
	return seasons.map((season) => ({
		season,
		upcoming: season === nextDraft(seasons),
		rounds: Array.from({ length: numRounds }, (_, i) =>
			cell(all, season, i + 1),
		),
	}));
};
