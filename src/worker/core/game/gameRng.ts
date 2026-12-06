import { RandomPurpose, streamFor } from "@fne/kernel";
import g from "../../util/g.ts";

// One stream per game from the league seed and the game id, so a game replays alone. Attempt 0 is the game as the season plays it, and a forced result searches the later attempts.
export const gameRng = (gid: number, attempt = 0) =>
	streamFor(RandomPurpose.game, g.get("scoutingSeed"), gid, attempt);
