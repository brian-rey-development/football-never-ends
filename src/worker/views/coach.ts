import type { CoachExecutive } from "../../common/executiveTypes.ts";
import {
	coachCareer,
	gradesAmong,
	lastCompletedSeason,
} from "../core/executive/coach/index.ts";
import {
	loadCoachBoard,
	ageOfCoach,
	placementOf,
	recordGapOf,
	toPublicCoach,
	meetingsWith,
} from "../core/executive/view/index.ts";
import { jobRecord, isCoach } from "../core/executive/index.ts";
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

const outsideField = async (coach: CoachExecutive) => {
	const board = await loadCoachBoard();
	return {
		grades: board.gradesOf(coach),
		gradedAmong: board.gradedAmong(coach),
	};
};

const collegeOf = (career: Awaited<ReturnType<typeof coachCareer>>) =>
	career.college.map(({ program, startSeason, endSeason, won, lost }) => ({
		program,
		startSeason,
		endSeason,
		won,
		lost,
	}));

const standingOf = async (coach: CoachExecutive) => {
	const graded = await gradesAmong(coach.eid);
	return graded
		? { grades: graded.grades, gradedAmong: graded.field }
		: outsideField(coach);
};

const profile = async (coach: CoachExecutive) => {
	const career = await coachCareer(coach);
	const placement = placementOf(coach);
	const lastSeason = lastCompletedSeason();
	return {
		season: g.get("season"),
		coach: toPublicCoach(coach),
		age: ageOfCoach(coach),
		meetings: await meetingsWith(coach.eid),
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
		if (found === undefined || !isCoach(found)) {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = { errorMessage: "Head coach not found" };
			return returnValue;
		}
		return profile(found);
	},
});
