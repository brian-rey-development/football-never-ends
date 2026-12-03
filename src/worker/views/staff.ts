import {
	currentSeasonRow,
	meetingsWith,
	objectivesOf,
	planOf,
	publicCoach,
	publicOwner,
	staffOf,
} from "../core/executive/view/index.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";

const teamOf = (tid: number) => {
	const info = g.get("teamInfoCache")[tid];
	return {
		tid,
		region: info?.region ?? "",
		name: info?.name ?? "",
		abbrev: info?.abbrev ?? "",
	};
};

const loadStaff = async (tid: number) => {
	const { owner, coach } = await staffOf(tid);
	return {
		team: teamOf(tid),
		season: g.get("season"),
		owner: owner && publicOwner(owner, tid),
		coach: coach && (await publicCoach(coach, tid)),
		ownerMeetings: owner && (await meetingsWith(owner.eid)),
		coachMeetings: coach && (await meetingsWith(coach.eid)),
		objectives: await objectivesOf(await currentSeasonRow(tid)),
		plan: await planOf(tid, g.get("season")),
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
