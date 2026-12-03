import type { CollegeTeam } from "@fne/college";
import college, { collegeOn } from "../../college/index.ts";

// A head coach job in the NFL is a call to one of the few programs that win on their own, so only the top of the table is looked at
const COLLEGE_CANDIDATES = 5;

// A college head coach who could take a pro job. The program's own coach has no executive record until a pro team hires him.
export type CollegeProgramRef = {
	ctid: number;
	program: string;
	coach: string;
	startSeason: number;
	won: number;
	lost: number;
};

const refOf = (team: CollegeTeam): CollegeProgramRef => {
	const mine = team.history.filter(
		(line) => line.season >= team.regime.startSeason,
	);
	return {
		ctid: team.ctid,
		program: team.name,
		coach: team.regime.coach,
		startSeason: team.regime.startSeason,
		won: mine.reduce((sum, line) => sum + line.won, 0),
		lost: mine.reduce((sum, line) => sum + line.lost, 0),
	};
};

// Programs where the current coach has coached at least one season, best prestige first
export const loadCollegeCandidates = async (): Promise<CollegeProgramRef[]> => {
	if (!collegeOn()) {
		return [];
	}
	try {
		const teams = await college.service.getTeams();
		return teams
			.filter((team) => team.history.length > 0)
			.toSorted((a, b) => b.prestige - a.prestige || a.ctid - b.ctid)
			.slice(0, COLLEGE_CANDIDATES)
			.map(refOf);
	} catch (error) {
		console.error("Could not read the college programs, skipping them", error);
		return [];
	}
};
