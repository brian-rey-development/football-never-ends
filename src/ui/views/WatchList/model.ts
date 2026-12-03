import type { WatchedPlayer } from "@fne/football";
import { copy, fill } from "../../copy.ts";

const ONE = 1;

// The Stats and Ratings pages read the pro league, so a watched player still in college is only on this list
export const collegeNotice = (players: WatchedPlayer[]) => {
	const count = players.filter((p) => p.status === "college").length;
	if (count === 0) {
		return undefined;
	}
	const notice = copy.watchList.collegeNotice;
	return fill(count === ONE ? notice.one : notice.many, { count });
};
