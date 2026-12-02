import { getGamePrediction } from "./gamePrediction.ts";

export type SpreadInput = {
	ovrs: [number, number];
	homeCourtAdvantage: number;
	neutral: boolean;
	numPeriods: number;
	quarterLength: number;
};

// The pre-game line the win probability model starts from, shared so the engine and the live screen agree
export const gameSpread = (input: SpreadInput) =>
	getGamePrediction(input).spread;
