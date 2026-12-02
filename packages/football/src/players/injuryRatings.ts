// The ratings a serious injury can take points from, which the scouting model also reads to know which ratings an injury makes stale
export const INJURY_RATINGS: readonly string[] = ["spd", "endu", "thp"];

export const INJURY_RATING_LOSS_MAX = 20;

// An injury this long, in games of a basketball season, can take points from the ratings above. The chance rises with the games out until it is certain.
const INJURY_LOSS_MIN_NORMALIZED_GAMES = 25;
const INJURY_LOSS_CERTAIN_NORMALIZED_GAMES = 82;

// Games out as a number of basketball games, so every sport's injuries are on one scale
export const getNormalizedGames = (games: number) => games * 3;

// The chance that an injury of this many games takes points from the ratings above, which writePlayerStats rolls and the scouting model assumes
export const getRatingLossChance = (games: number) => {
	const normalized = getNormalizedGames(games);
	return normalized > INJURY_LOSS_MIN_NORMALIZED_GAMES
		? Math.min(1, normalized / INJURY_LOSS_CERTAIN_NORMALIZED_GAMES)
		: 0;
};
