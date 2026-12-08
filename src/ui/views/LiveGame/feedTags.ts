import type { Play } from "../../util/matchCenter/index.ts";
import { levelOf } from "./feedText.ts";

export type PlayTag = {
	id:
		| "touchdown"
		| "interception"
		| "fumble"
		| "sack"
		| "fourthDown"
		| "big"
		| "firstDown";
	tone: "score" | "loss" | "gain" | "plain";
};

const EXPLOSIVE = { run: 10, pass: 20 } as const;

const isBig = ({ kind, yards, turnover }: Play) =>
	!turnover && (kind === "run" || kind === "pass") && yards >= EXPLOSIVE[kind];

const takeaway = ({ turnover, pass }: Play): PlayTag[] => {
	if (!turnover) {
		return [];
	}
	return [{ id: pass?.intercepted ? "interception" : "fumble", tone: "loss" }];
};

// What a coordinator would circle on the play sheet, the most important first
export const tagsOfPlay = (play: Play): PlayTag[] => {
	const scrimmage = ["run", "pass", "sack"].includes(play.kind);
	const rows: [boolean, PlayTag][] = [
		[play.touchdown, { id: "touchdown", tone: "score" }],
		[play.kind === "sack", { id: "sack", tone: "loss" }],
		[play.down === 4 && scrimmage, { id: "fourthDown", tone: "plain" }],
		[isBig(play), { id: "big", tone: "gain" }],
		[
			play.firstDown && !play.touchdown && !play.turnover,
			{ id: "firstDown", tone: "plain" },
		],
	];
	return [
		...takeaway(play),
		...rows.filter(([on]) => on).map(([, tag]) => tag),
	];
};

export type FeedFilter = "all" | "scoring" | "key";

export const keptBy = (play: Play, filter: FeedFilter) => {
	if (filter === "all") {
		return true;
	}
	if (filter === "scoring") {
		return play.points[0] + play.points[1] > 0;
	}
	return levelOf(play) !== "routine" || play.points[0] + play.points[1] > 0;
};
