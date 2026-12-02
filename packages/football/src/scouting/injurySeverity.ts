export type InjurySeverity = "minor" | "moderate" | "significant";

const MINOR_SEASON_SHARE = 0.1;
const MODERATE_SEASON_SHARE = 0.3;

// Shares of a regular season, so the labels mean the same thing whatever the length of the schedule
export const getInjurySeverity = (
	games: number,
	numGames: number,
): InjurySeverity => {
	const share = games / Math.max(1, numGames);
	if (share <= MINOR_SEASON_SHARE) {
		return "minor";
	}
	return share <= MODERATE_SEASON_SHARE ? "moderate" : "significant";
};
