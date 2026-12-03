import { PLAYER } from "./constants.ts";
import { isCollegePlayer } from "./isCollegePlayer.ts";

const FREE_AGENT = "FA";
const IN_COLLEGE = "College";

const OFF_A_TEAM: Record<number, string> = {
	[PLAYER.UNDRAFTED]: "Draft prospect",
	[PLAYER.RETIRED]: "Retired",
};

// The short place shown beside a player's name: his team, or where he is when he has none
export const whereHePlays = (
	tid: number,
	abbrevOf: (tid: number) => string | undefined,
) =>
	isCollegePlayer({ tid })
		? IN_COLLEGE
		: (OFF_A_TEAM[tid] ?? abbrevOf(tid) ?? FREE_AGENT);
