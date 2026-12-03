import type { Achievement } from "../../common/types/achievements.ts";
import type { Awards } from "../../common/types/awards.ts";
import { mockIDBLeague, resetCache, resetG } from "../../test/helpers.ts";
import { idb } from "../db/idb.ts";
import achievements from "./achievements.ts";
import g from "./g.ts";
import helpers from "./helpers.ts";
import playerGenerate from "../core/player/generate.ts";
import teamGenerate from "../core/team/generate.ts";
import genSeasonRow from "../core/team/genSeasonRow.ts";

export const makeAwards = (
	awards: Partial<Awards> & Pick<Awards, "awards">,
): Awards => {
	return {
		season: g.get("season"),
		bestRecord: 0,
		bestRecordConfs: {},
		bestRecordDivs: {},
		...awards,
	};
};

type AchievementWithCheck = Achievement & {
	check: NonNullable<Achievement["check"]>;
};

export const get = (slug: string) => {
	const achievement = achievements.find(
		(achievement2) => slug === achievement2.slug,
	);
	if (!achievement) {
		throw new Error(`No achievement found for slug "${slug}"`);
	}
	if (!achievement.check) {
		throw new Error(`No check function for slug "${slug}"`);
	}
	return achievement as AchievementWithCheck;
};

export const cbBeforeAll = async () => {
	resetG();
	g.setWithoutSavingToDB("season", 2013);
	g.setWithoutSavingToDB("userTid", 7);

	const teamsDefault = helpers.getTeamsDefault();
	await resetCache({
		players: [
			playerGenerate(0, 30, 2010, true),
			playerGenerate(0, 30, 2010, true),
		],
		teams: teamsDefault.map(teamGenerate),
		teamSeasons: teamsDefault.map((t) => genSeasonRow(t)),
	});

	idb.league = mockIDBLeague();
};
export const cbAfterAll = () => {
	Reflect.set(idb, "league", undefined);
};
