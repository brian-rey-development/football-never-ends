import { RandomPurpose, streamFor } from "@fne/kernel";
import g from "../../util/g.ts";

// One stream per game from the league seed and the game id, so a game replays alone. Attempt 0 is the game as the season plays it, and a forced result searches the later attempts.
export const gameRng = (gid: number, attempt = 0) =>
	streamFor(RandomPurpose.game, g.get("scoutingSeed"), gid, attempt);

// What the season adds after a game (who is hurt, for how long) draws from its own stream per game id, so the injuries replay with the game and the sim's draw count never moves them
export const postGameRng = (gid: number) =>
	streamFor(RandomPurpose.postGame, g.get("scoutingSeed"), gid);

// An exhibition belongs to no league, and its game id is already drawn at random
export const exhibitionRng = (gid: number) =>
	streamFor(RandomPurpose.game, 0, gid);
