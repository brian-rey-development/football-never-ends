import { profileStatus } from "./status.ts";
import {
	archetypeOf,
	type RatingView,
	type FootballProfile,
	type ProfileRating,
	getPositionConfig,
} from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import college from "../../core/college/index.ts";
import { collegeOn } from "../../core/college/index.ts";
import { getConsensusEstimate } from "../../core/player/teamPerception.ts";
import g from "../../util/g.ts";
import { getAdvanced } from "./advanced.ts";
import { getCareer } from "./career.ts";
import { programNamed, shapeCollegeCareer } from "./college.ts";
import { getAvailability, getContract } from "./contract.ts";
import {
	getDevelopment,
	getFit,
	getOtherRatings,
	getRatingGroups,
	getStarterReference,
	ovrEstimate,
	potEstimate,
} from "./estimates.ts";
import { getPerformance } from "./performance.ts";
import { loadUserScoutingLevel } from "../../core/scouting/estimate/levels.ts";
import { getUserEstimate } from "../../core/scouting/estimate/levels.ts";
// The market view rule, public knowledge only, so it is safe to show next to the user's own estimate
const marketView = (p: Player) => {
	const e = getConsensusEstimate(p, { intervals: true });
	const [ovrLo, ovrHi] = e.ovrRange ?? [e.ovr, e.ovr];
	const [potLo, potHi] = e.potRange ?? [e.pot, e.pot];
	return {
		ovr: { est: e.ovr, lo: ovrLo, hi: ovrHi },
		pot: { est: e.pot, lo: potLo, hi: potHi },
	};
};

const ratingViews = (ratings: ProfileRating[]) =>
	Object.fromEntries(
		ratings.map((r): [string, RatingView] => [
			r.key,
			{ est: r.est, ref: r.ref },
		]),
	);

const getCollege = async (p: Player) =>
	p.collegeCareer?.seasons.length
		? shapeCollegeCareer(p, await college.service.getTeams())
		: undefined;

const getCollegeProgram = async (p: Player) => {
	const enabled = collegeOn();
	return enabled && p.college
		? programNamed(p.college, await college.service.getTeams(), enabled)
		: undefined;
};

export const getFootballProfile = async (
	p: Player,
): Promise<FootballProfile | undefined> => {
	const row = p.ratings.at(-1);
	const config = row ? getPositionConfig(row.pos) : undefined;
	if (!row || !config) {
		return undefined;
	}
	await loadUserScoutingLevel();
	const estimate = getUserEstimate(p, row);
	const reference = await getStarterReference(row.pos);
	const ratingGroups = getRatingGroups(row.pos, estimate, reference);
	const otherRatings = getOtherRatings(row.pos, estimate, reference);
	const ovr = ovrEstimate(estimate);
	return {
		status: profileStatus(p.tid),
		archetype: archetypeOf(
			row.pos,
			ratingViews([
				...ratingGroups.flatMap((group) => group.ratings),
				...otherRatings,
			]),
		),
		pos: row.pos,
		posName: config.name,
		ovr,
		pot: potEstimate(estimate),
		market: marketView(p),
		starterOvr: reference.ovr,
		ratingGroups,
		otherRatings,
		yearsInLeague: Math.max(0, g.get("season") - p.draft.year),
		performance: await getPerformance(p, row.pos),
		career: getCareer(p, config),
		advanced: await getAdvanced(p, row.pos, config),
		development: getDevelopment(p),
		ageBand: reference.ageBand,
		fit: await getFit(p, row.pos, reference),
		contract: await getContract(p),
		availability: getAvailability(p),
		college: await getCollege(p),
		collegeProgram: await getCollegeProgram(p),
	};
};
