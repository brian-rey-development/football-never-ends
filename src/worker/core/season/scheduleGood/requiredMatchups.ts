import type {
	Level,
	MyTeam,
	NumGamesTargets,
	PlannedTargets,
	TeamsByLevel,
} from "./types.ts";
import {
	initScheduleCounts,
	TidsEither,
	type RequiredMatchupsState,
} from "./state.ts";
import { LEVELS } from "./types.ts";

// Record either games only when wanted by both teams (always happens if divs/confs are even, but otherwise probably won't)
const addEitherIfWantedByBoth = (
	{ scheduleCounts, tidsEither, tidsEitherTemp }: RequiredMatchupsState,
	t: MyTeam,
	t2: MyTeam,
	level: Level,
) => {
	if (!tidsEitherTemp.has(t.tid, t2.tid)) {
		tidsEitherTemp.add(t.tid, t2.tid);
		return;
	}
	tidsEitherTemp.remove(t.tid, t2.tid);
	tidsEither.add(t.tid, t2.tid);
	scheduleCounts[t.tid]![level].either += 1;
	scheduleCounts[t2.tid]![level].either += 1;
};

const addRequiredMatchup = (
	state: RequiredMatchupsState,
	t: MyTeam,
	t2: MyTeam,
	level: Level,
	numGamesPerTeam: number,
) => {
	// Record home games, away games will be handled by t2
	const numHome = Math.floor(numGamesPerTeam / 2);
	for (let i = 0; i < numHome; i++) {
		state.tidsDone.push([t.tid, t2.tid]);
		state.scheduleCounts[t.tid]![level].home += 1;
		state.scheduleCounts[t2.tid]![level].away += 1;
	}

	if (numGamesPerTeam % 2) {
		addEitherIfWantedByBoth(state, t, t2, level);
	}
};

const addTeamRequiredMatchups = (
	state: RequiredMatchupsState,
	t: MyTeam,
	teamsGrouped: TeamsByLevel,
	numGamesTargets: NumGamesTargets,
) => {
	for (const level of LEVELS) {
		for (const t2 of teamsGrouped[level]) {
			if (t.tid !== t2.tid) {
				const numGamesPerTeam = numGamesTargets.perTeam[level];
				addRequiredMatchup(state, t, t2, level, numGamesPerTeam);
			}
		}
	}
};

const initRequiredState = (teams: MyTeam[]): RequiredMatchupsState => ({
	scheduleCounts: initScheduleCounts(teams),
	tidsDone: [],
	tidsEither: new TidsEither(),
	tidsEitherTemp: new TidsEither(),
});

// Required matchups are the games every team must play against each team in a group, which don't depend on randomness
export const makeRequiredMatchups = (
	teams: MyTeam[],
	{ teamsGroupedByDid, numGamesTargetsByDid }: PlannedTargets,
) => {
	const state = initRequiredState(teams);
	for (const t of teams) {
		const did = t.seasonAttrs.did;
		const grouped = teamsGroupedByDid[did]!;
		addTeamRequiredMatchups(state, t, grouped, numGamesTargetsByDid[did]!);
	}
	return state;
};
