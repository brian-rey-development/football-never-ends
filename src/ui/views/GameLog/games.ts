import type { Game } from "../../../common/types/game.ts";

// The list runs newest first, so the next game sits one row above the current one
export const findPrevNextGids = (
	games: readonly Game[],
	currentGid: number,
) => {
	const i = games.findIndex((game) => game.gid === currentGid);
	return i < 0
		? { currentGidInList: false, prevGid: undefined, nextGid: undefined }
		: {
				currentGidInList: true,
				nextGid: games[i - 1]?.gid,
				prevGid: games[i + 1]?.gid,
			};
};
