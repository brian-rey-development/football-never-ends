import type { DraftClass, FootballDraftScouting } from "@fne/football";
import type { DetailPair } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type Board = Pick<FootballDraftScouting, "capacity" | "enabled">;

// A class still in college has no prospects in the pool yet, so a count of them would read as an empty class
const countTiles = (draftClass: DraftClass): DetailPair[] => {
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
): DetailPair[] => [
	...countTiles(draftClass),
	...(enabled
		? [
				{
					label: copy.draftScouting.tiles.reportsLeft,
					value: fill(copy.draftScouting.tiles.remaining, {
						remaining: capacity.remaining,
						perWeek: capacity.perWeek,
					}),
				},
			]
		: []),
];
