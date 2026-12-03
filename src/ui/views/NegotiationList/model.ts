import type { MarketPlayer } from "../../../common/footballMarket.ts";

export const willingOf = (players: MarketPlayer[]) =>
	players.filter((p) => p.mood?.willing);

export const totalAsk = (players: MarketPlayer[]) =>
	players.reduce((sum, p) => sum + p.asking, 0);

// Only a hard cap can block re-signing your own players, and only the willing ones would be signed
export const isOverHardCap = (
	players: MarketPlayer[],
	capSpace: number,
	hardCap: boolean,
) => hardCap && totalAsk(willingOf(players)) > capSpace;

// The shape the worker's re-sign all action reads
export const toSignRequest = (p: MarketPlayer) => ({
	pid: p.pid,
	mood: {
		user: { willing: p.mood?.willing ?? false, contractAmount: p.asking },
	},
	contract: { exp: p.exp },
});
