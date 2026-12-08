import {
	currentSeasonRow,
	meetingsWith,
	objectivesOf,
	planOf,
	publicCoach,
	publicCoordinator,
	publicOwner,
	staffOf,
} from "../core/executive/view/index.ts";
import { idb } from "../db/idb.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";

const teamOf = (tid: number) => {
	const info = g.get("teamInfoCache")[tid];
	return {
		tid,
		region: info?.region ?? "",
		name: info?.name ?? "",
		abbrev: info?.abbrev ?? "",
	};
};

// The team's record this season and its place in the league by winning percentage, ties sharing the higher place
const recordOf = async (tid: number) => {
	const rows = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsBySeasonTid",
		[[g.get("season")], [g.get("season"), "Z"]],
	);
	const own = rows.find((row) => row.tid === tid);
	if (!own) {
		return undefined;
	}
	const winp = helpers.calcWinp(own);
	return {
		won: own.won,
		lost: own.lost,
		tied: own.tied,
		rank: 1 + rows.filter((row) => helpers.calcWinp(row) > winp).length,
		count: rows.length,
	};
};

const loadStaff = async (tid: number) => {
	const { owner, coach, oc, dc } = await staffOf(tid);
	return {
		team: teamOf(tid),
		season: g.get("season"),
		owner: owner && publicOwner(owner, tid),
		coach: coach && (await publicCoach(coach, tid)),
		oc: oc && (await publicCoordinator(oc, tid)),
		dc: dc && (await publicCoordinator(dc, tid)),
		ownerMeetings: owner && (await meetingsWith(owner.eid)),
		coachMeetings: coach && (await meetingsWith(coach.eid)),
		objectives: await objectivesOf(await currentSeasonRow(tid)),
		plan: await planOf(tid, g.get("season")),
		record: await recordOf(tid),
	};
};

export default defineView({
	id: "staff",
	load: async () => {
		if (g.get("spectator")) {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = { errorMessage: "Your team has no staff to show." };
			return returnValue;
		}
		return await loadStaff(g.get("userTid"));
	},
});
