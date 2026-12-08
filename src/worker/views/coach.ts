import {
	coachCareer,
	lastCompletedSeason,
} from "../core/executive/coach/index.ts";
import {
	loadCoachBoard,
	ageOfCoach,
	placementOf,
	recordGapOf,
	toPublicCoach,
	meetingsWith,
	tendenciesOf,
} from "../core/executive/view/index.ts";
import {
	type CoachingExecutive,
	isCoaching,
	jobRecord,
} from "../core/executive/index.ts";
import { idb } from "../db/idb.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";

const processInputs = (params: { eid?: string }) => ({
	eid: Number.parseInt(params.eid ?? "", 10),
});

const teamOf = (tid: number | undefined) => {
	const info = tid === undefined ? undefined : g.get("teamInfoCache")[tid];
	return tid !== undefined && info
		? { tid, region: info.region, name: info.name, abbrev: info.abbrev }
		: undefined;
};

const collegeOf = (career: Awaited<ReturnType<typeof coachCareer>>) =>
	career.college.map(({ program, startSeason, endSeason, won, lost }) => ({
		program,
		startSeason,
		endSeason,
		won,
		lost,
	}));

const standingOf = async (coach: CoachingExecutive) => {
	const board = await loadCoachBoard(coach.role);
	const person = coach as (typeof board.coaches)[number];
	return {
		grades: board.gradesOf(person),
		gradedAmong: board.gradedAmong(person),
		tendencies: tendenciesOf(coach),
	};
};

const isUsersStaff = (tid: number | undefined) =>
	!g.get("spectator") && tid === g.get("userTid");

const profile = async (coach: CoachingExecutive) => {
	const career = await coachCareer(coach);
	const placement = placementOf(coach);
	const lastSeason = lastCompletedSeason();
	return {
		season: g.get("season"),
		coach: toPublicCoach(coach),
		age: ageOfCoach(coach),
		yours: isUsersStaff(placement.tid),
		meetings:
			coach.role === "coach" ? await meetingsWith(coach.eid) : undefined,
		recordGap: recordGapOf(coach),
		placement,
		team: teamOf(placement.tid),
		...(await standingOf(coach)),
		job: jobRecord(coach.tenures, career.seasons, g.get("season")),
		seasons: career.seasons.map((row) => ({
			...row,
			inProgress: row.season > lastSeason,
		})),
		college: collegeOf(career),
	};
};

export default defineView({
	id: "coach",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			prevInputs?.eid === inputs.eid &&
			!updateEvents.has("firstRun") &&
			!updateEvents.has("newPhase") &&
			!updateEvents.has("playerMovement") &&
			!updateEvents.has("gameAttributes") &&
			!updateEvents.has("gameSim") &&
			!updateEvents.has("team")
		) {
			return;
		}
		const found = Number.isNaN(inputs.eid)
			? undefined
			: await idb.cache.executives.get(inputs.eid);
		if (found === undefined || !isCoaching(found)) {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = { errorMessage: "Coach not found" };
			return returnValue;
		}
		return profile(found);
	},
});
