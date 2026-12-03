import g from "../../worker/util/g.ts";
import {
	makeCase,
	OTHER_TID,
	SEASON,
	USER_TID,
	type CaseOptions,
	type TestPlayer,
} from "./testKit.ts";
import type { ScoutingStatsRow } from "@fne/football/scouting";

const FULL_MINUTES = 32;

// Stats rows of a sport carry hundreds of columns, and the estimate only reads the few that say how much the player played
export const withStats = <T extends TestPlayer>(
	p: T,
	rows: readonly ScoutingStatsRow[],
): T => ({ ...p, stats: rows as unknown as T["stats"] });

// A veteran who has played for one team in each of his seasons, a starter or a backup
export const makeVeteran = (
	base: TestPlayer,
	options: Omit<CaseOptions, "yearsInLeague" | "age"> & {
		years: number;
		age: number;
		share?: number;
	},
) => {
	const { years, age, share = 1, ...rest } = options;
	const tid = rest.tid ?? OTHER_TID;
	const games = g.get("numGames") * share;
	return withStats(
		makeCase(base, { ...rest, tid, yearsInLeague: years, age }),
		Array.from({ length: years + 1 }, (_, i) => ({
			season: SEASON - years + i,
			tid,
			playoffs: false,
			gs: games,
			gp: games,
			min: games * FULL_MINUTES,
		})),
	);
};

export const makeOwnVeteran = (
	base: TestPlayer,
	pid: number,
	years: number,
	age: number,
) => makeVeteran(base, { pid, tid: USER_TID, years, age });

export type Scenario = {
	name: string;
	make: (base: TestPlayer, pid: number) => TestPlayer;
};
