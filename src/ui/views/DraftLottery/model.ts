import type { DraftPickWithoutKey } from "../../../common/types/draft.ts";

export type OrderPick = DraftPickWithoutKey & { overall: number };

// The worker sends the picks sorted by round and pick, so the overall number is the place in that list
export const withOverall = (
	picks: readonly DraftPickWithoutKey[],
): OrderPick[] => picks.map((dp, i) => ({ ...dp, overall: i + 1 }));

export const roundsOf = (picks: readonly OrderPick[]) => [
	...new Set(picks.map((dp) => dp.round)),
];

export const userPicks = (
	picks: readonly OrderPick[],
	userTids: readonly number[],
) => picks.filter((dp) => userTids.includes(dp.tid));
