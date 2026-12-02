export type OvertimeType = "suddenDeath" | "exceptFg" | "bothPossess";

// Every league setting the game engine reads, resolved for the phase the game is played in, so the engine never reads league state
export type GameSimSettings = {
	numPeriods: number;
	// Minutes
	quarterLength: number;
	overtimeLength: number;
	overtimeType: OvertimeType;
	// Infinity means overtime until somebody wins
	maxOvertimes: number;
	shootoutRounds: number;
	twoPointConversions: boolean;
	scrimmageTouchbackKickoff: number;
	homeCourtAdvantage: number;
	pace: number;
	passFactor: number;
	passYdsFactor: number;
	rushYdsFactor: number;
	completionFactor: number;
	scrambleFactor: number;
	sackFactor: number;
	intFactor: number;
	fumbleFactor: number;
	foulRateFactor: number;
	fgAccuracyFactor: number;
	fourthDownFactor: number;
	onsideFactor: number;
	onsideRecoveryFactor: number;
	// A team without a scheme draws its fourth down tendency from these
	lid: number;
	season: number;
};
