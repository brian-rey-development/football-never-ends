import type { MarketPlayer } from "../../../common/footballMarket.ts";

export type CapPath = {
	space: number;
	expiring: number;
	asks: number;
};

// What the user's own willing players would ask, since only those can be re-signed. Amounts are in thousands
const willingAsks = (players: readonly MarketPlayer[], userTid: number) =>
	players
		.filter((p) => p.tid === userTid && p.currentMood?.willing)
		.reduce((sum, p) => sum + p.asking, 0);

export const capPath = (
	view: { projectedCapSpace: number; expiringAmount: number },
	players: readonly MarketPlayer[],
	userTid: number,
): CapPath => ({
	space: view.projectedCapSpace,
	expiring: view.expiringAmount,
	asks: willingAsks(players, userTid),
});
