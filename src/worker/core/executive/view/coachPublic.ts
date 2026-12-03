import type {
	CoachBackground,
	CoachExecutive,
	CoachScheme,
} from "../../../../common/executiveTypes.ts";
import type { GameAttributesLeague } from "../../../../common/types/gameAttributes.ts";
import g from "../../../util/g.ts";
import { lastCompletedSeason } from "../coach/grades.ts";
import { hasRetired, inPool } from "../coach/pool.ts";
import { openTenureOf } from "../kernel/tenure.ts";

// Public facts only. The traits, the archetype and the rapport never leave the worker.
export type PublicCoach = {
	eid: number;
	firstName: string;
	lastName: string;
	gender: GameAttributesLeague["gender"];
	born: number;
	background: CoachBackground;
	scheme: CoachScheme;
};

type CoachStatus = "pro" | "college" | "available" | "retired";

export type CoachPlacement = {
	status: CoachStatus;
	tid?: number;
	program?: string;
	since?: number;
};

export const toPublicCoach = (coach: CoachExecutive): PublicCoach => ({
	eid: coach.eid,
	firstName: coach.firstName,
	lastName: coach.lastName,
	gender: coach.gender,
	born: coach.born.year,
	background: coach.background,
	scheme: { ...coach.scheme },
});

// Where he works now. A coach who is neither working nor on the market is retired, even when he aged out of the pool
export const placementOf = (coach: CoachExecutive): CoachPlacement => {
	const tenure = openTenureOf(coach);
	if (tenure) {
		return { status: "pro", tid: tenure.tid, since: tenure.start.season };
	}
	const stint = coach.collegeStints.find((s) => s.endSeason === undefined);
	if (stint) {
		return {
			status: "college",
			program: stint.program,
			since: stint.startSeason,
		};
	}
	const waiting = !hasRetired(coach) && inPool(coach, lastCompletedSeason());
	return { status: waiting ? "available" : "retired" };
};

// A first tenure that began before the league's first season is backstory, so its years have no game results to list
export type RecordGap = {
	team: string;
	since: number;
	until?: number;
	firstSeason: number;
};

export const recordGapOf = (coach: CoachExecutive): RecordGap | undefined => {
	const first = coach.tenures[0];
	const firstSeason = g.get("startingSeason");
	if (first === undefined || first.start.season >= firstSeason) {
		return undefined;
	}
	return {
		team: g.get("teamInfoCache")[first.tid]?.name ?? "",
		since: first.start.season,
		...(first.end === undefined ? {} : { until: first.end.season }),
		firstSeason,
	};
};

export const ageOfCoach = (coach: CoachExecutive) =>
	g.get("season") - coach.born.year;
