import { copy } from "../../copy.ts";
import type { View } from "@fne/contract";
import type { StatItem } from "@fne/ui";

export type TransactionsView = View<"transactions">;
export type Move = TransactionsView["events"][number];

export type MoveType =
	| "all"
	| "trade"
	| "freeAgent"
	| "reSigned"
	| "release"
	| "draft";

export const MOVE_TYPES: { id: MoveType; label: string }[] = [
	{ id: "all", label: copy.transactions.types.all },
	{ id: "trade", label: copy.transactions.types.trade },
	{ id: "freeAgent", label: copy.transactions.types.freeAgent },
	{ id: "reSigned", label: copy.transactions.types.reSigned },
	{ id: "release", label: copy.transactions.types.release },
	{ id: "draft", label: copy.transactions.types.draft },
];

export const MOVE_LABEL: Record<string, string> = copy.transactions.labels;

export const moveTypeOf = (raw: string): MoveType =>
	MOVE_TYPES.find((t) => t.id === raw)?.id ?? "all";

export const countsByType = (moves: Move[]): StatItem[] =>
	MOVE_TYPES.filter((t) => t.id !== "all").map((t) => ({
		label: t.label,
		value: moves.filter((m) => m.type === t.id).length,
	}));

export type SeasonGroup = { season: number; moves: Move[] };

// Moves arrive newest first, so grouping keeps that order inside and across seasons
export const bySeason = (moves: Move[]): SeasonGroup[] =>
	[...Map.groupBy(moves, (m) => m.season)].map(([season, list]) => ({
		season,
		moves: list,
	}));
