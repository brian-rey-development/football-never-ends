import type {
	DraftClass,
	FootballDraftScouting,
	ScoutedProspect,
} from "@fne/football";
import type { StatItem } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type Board = Pick<FootballDraftScouting, "capacity" | "enabled">;

// A class still in college has no prospects in the pool yet, so a count of them would read as an empty class
const countTiles = (draftClass: DraftClass): StatItem[] => {
	if (draftClass.inCollege) {
		return [];
	}
	const scouted = draftClass.prospects.filter((p) => p.scouting.reports > 0);
	return [
		{
			label: copy.terms.prospects.label,
			value: String(draftClass.prospects.length),
		},
		{
			label: copy.draftScouting.tiles.scouted,
			value: String(scouted.length),
		},
	];
};

export const summaryItems = (
	{ capacity, enabled }: Board,
	draftClass: DraftClass,
): StatItem[] => [
	...countTiles(draftClass),
	...(enabled
		? [
				{
					label: copy.draftScouting.tiles.reportsLeft,
					value: String(capacity.remaining),
					note: fill(copy.draftScouting.tiles.perWeek, {
						count: capacity.perWeek,
					}),
				},
			]
		: []),
];

const ABILITY_STEP = 5;

// A scouted estimate never shows finer than five, so the class is binned on the same grid
const roundedToFive = (value: number) =>
	Math.round(value / ABILITY_STEP) * ABILITY_STEP;

export type AbilitySpread = {
	values: number[];
	domain: readonly [number, number];
	bins: number;
	top: number | undefined;
};

export const abilitySpread = (
	prospects: readonly ScoutedProspect[],
): AbilitySpread => {
	const values = prospects.map((p) => roundedToFive(p.ovr.est));
	const low = Math.min(...values);
	const high = Math.max(...values) + ABILITY_STEP;
	const first = prospects.reduce<ScoutedProspect | undefined>(
		(best, p) => (!best || p.rank < best.rank ? p : best),
		undefined,
	);
	return {
		values,
		domain: [low, high],
		bins: (high - low) / ABILITY_STEP,
		top: first && roundedToFive(first.ovr.est),
	};
};
