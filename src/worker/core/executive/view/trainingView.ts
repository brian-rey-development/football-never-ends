import { PHASE } from "../../../../common/constants.ts";
import type {
	TrainingFocus,
	TrainingPlan,
} from "../../../../common/executiveTypes.ts";
import type { GradedSkill } from "../../../../common/staffSkills.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { gradesAmong } from "../coach/career.ts";
import {
	defaultPlan,
	FOCUS_RATINGS,
	INTENSITY_DEVELOPMENT,
	INTENSITY_INJURY,
	TRAINING_FOCI,
	TRAINING_INTENSITIES,
} from "../coach/training.ts";
import { loadStaffContext } from "../kernel/staffContext.ts";
import { staffOf } from "./staffView.ts";

type CampGroup = "QB" | "RB" | "REC" | "OL" | "DL" | "LB" | "DB" | "K";

const GROUP_OF: Record<string, CampGroup> = {
	QB: "QB",
	RB: "RB",
	WR: "REC",
	TE: "REC",
	OL: "OL",
	DL: "DL",
	LB: "LB",
	CB: "DB",
	S: "DB",
	K: "K",
	P: "K",
};

type CampRow = {
	group: CampGroup;
	players: number;
	before: number;
	after: number;
};

type Pair = { group: CampGroup; before: number; after: number };

type RatingsRow = {
	season: number;
	pos: string;
	ovr: number;
	ovrs?: Partial<Record<string, number>>;
};

const ovrAt = (row: RatingsRow, pos: string) => row.ovrs?.[pos] ?? row.ovr;

const pairOf = (
	ratings: readonly RatingsRow[],
	season: number,
): Pair | undefined => {
	const after = ratings.find((r) => r.season === season);
	const before = ratings.find((r) => r.season === season - 1);
	const group = after && GROUP_OF[after.pos];
	if (!after || !before || !group) {
		return undefined;
	}
	return { group, before: ovrAt(before, after.pos), after: after.ovr };
};

const summarize = (pairs: Pair[]): CampRow[] => {
	const groups = new Map<CampGroup, Pair[]>();
	for (const pair of pairs) {
		groups.set(pair.group, [...(groups.get(pair.group) ?? []), pair]);
	}
	return [...groups].map(([group, rows]) => ({
		group,
		players: rows.length,
		before: rows.reduce((sum, r) => sum + r.before, 0) / rows.length,
		after: rows.reduce((sum, r) => sum + r.after, 0) / rows.length,
	}));
};

// Development happens at the start of the preseason, so until then the last camp is the one a season back
const lastCampSeason = () =>
	g.get("season") - (g.get("phase") >= PHASE.PRESEASON ? 0 : 1);

const lastCamp = async (tid: number, season: number) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const pairs = players.flatMap((p) => pairOf(p.ratings, season) ?? []);
	return summarize(pairs);
};

type Developer = { eid: number; firstName: string; lastName: string };

const developmentOf = async (
	person: Developer | undefined,
	skill: GradedSkill,
) => {
	const graded = person && (await gradesAmong(person.eid));
	return {
		person: person && {
			eid: person.eid,
			firstName: person.firstName,
			lastName: person.lastName,
		},
		grade: graded?.grades[skill],
		gradedAmong: graded?.field ?? 0,
	};
};

// Who develops which players and how he grades: quarterbacks under the offensive coordinator, the defense under the defensive one, the rest under the head coach
const coachPart = async (tid: number) => {
	const { coach, oc, dc } = await staffOf(tid);
	if (!coach) {
		return undefined;
	}
	return {
		quarterbacks: await developmentOf(oc, "qbDevelopment"),
		defense: await developmentOf(dc, "playerDevelopment"),
		others: await developmentOf(coach, "development"),
	};
};

const coachPlan = async (tid: number): Promise<TrainingPlan> => {
	const staff = (await loadStaffContext()).forTeam(tid);
	return staff.scheme
		? defaultPlan(staff.coach?.archetype)
		: { focus: "balanced", intensity: "normal" };
};

const focusOptions = () =>
	TRAINING_FOCI.map((focus: TrainingFocus) => ({
		focus,
		ratings: [...FOCUS_RATINGS[focus]],
	}));

const intensityOptions = () =>
	TRAINING_INTENSITIES.map((intensity) => ({
		intensity,
		development: INTENSITY_DEVELOPMENT[intensity],
		injury: INTENSITY_INJURY[intensity],
	}));

export const loadTraining = async (tid: number) => {
	const t = await idb.cache.teams.get(tid);
	const suggested = await coachPlan(tid);
	const campSeason = lastCampSeason();
	return {
		plan: t?.training ?? suggested,
		custom: t?.training !== undefined,
		suggested,
		coach: await coachPart(tid),
		foci: focusOptions(),
		intensities: intensityOptions(),
		campSeason,
		camp: await lastCamp(tid, campSeason),
	};
};
