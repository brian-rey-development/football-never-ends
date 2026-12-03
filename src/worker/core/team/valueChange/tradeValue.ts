import local from "../../../util/local.ts";

export const zscore = (value: number) =>
	(value - local.playerOvrMean) / local.playerOvrStd;

export const EXPONENT = 3;

// Value is on a scale where it makes sense to compare players. Trade value is what actually gets added up when evaluating a trade, to account for one great player being worth more than a few good players.
export const valueToTradeValue = (value: number) => {
	return value > 1 ? value ** EXPONENT : value;
};
export const tradeValueToValue = (tradeValue: number) => {
	return tradeValue > 1 ? tradeValue ** (1 / EXPONENT) : tradeValue;
};
