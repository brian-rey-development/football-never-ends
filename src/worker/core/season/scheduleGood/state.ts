import helpers from "../../../util/helpers.ts";
import type {
	Level,
	Matchup,
	MyTeam,
	NewScheduleGoodSettings,
	NumGamesTargetsByDid,
	TeamsGroupedByDid,
} from "./types.ts";

// Keep track of the number of home/away/either games assigned to each team, at either the div/conf/other level. "either" means that it's been determined a game between two teams is definitely necessary, but it has not yet been determined if it's a home or away game. Like if two teams only play each other twice, each will have one home and one away game. But if they play three times, there will be one more game that could go either way.
export type ScheduleCounts = Record<
	number,
	Record<
		Level,
		{
			home: number;
			away: number;
			either: number;
		}
	>
>;

export const initScheduleCounts = (teams: MyTeam[]) => {
	const scheduleCounts: ScheduleCounts = {};

	for (const t of teams) {
		scheduleCounts[t.tid] = {
			div: { home: 0, away: 0, either: 0 },
			conf: { home: 0, away: 0, either: 0 },
			other: { home: 0, away: 0, either: 0 },
		};
	}

	return scheduleCounts;
};

export class TidsEither {
	matchups = new Map<string, [number, number]>();

	// tid0 is the smaller one, for ease of comparison
	private getSortedTids(tid0: number, tid1: number): [number, number] {
		if (tid0 > tid1) {
			return [tid1, tid0];
		}
		return [tid0, tid1];
	}

	private makeKey(tids: [number, number]) {
		return `${tids[0]}-${tids[1]}`;
	}

	add(tid0: number, tid1: number) {
		const tids = this.getSortedTids(tid0, tid1);
		const key = this.makeKey(tids);
		if (this.matchups.has(key)) {
			throw new Error("Cannot add a duplicate matchup to TidsEither");
		}
		this.matchups.set(key, tids);
	}

	remove(tid0: number, tid1: number) {
		return this.matchups.delete(this.makeKey(this.getSortedTids(tid0, tid1)));
	}

	has(tid0: number, tid1: number) {
		return this.matchups.has(this.makeKey(this.getSortedTids(tid0, tid1)));
	}

	values() {
		return this.matchups.values();
	}

	clone() {
		const clone = new TidsEither();
		clone.matchups = helpers.deepCopy(this.matchups);
		return clone;
	}
}

export class SkippedGameCounts {
	private skippedGamesByTid = new Map<number, number>();

	add(tid: number, amount: number = 1) {
		const current = this.skippedGamesByTid.get(tid) ?? 0;
		this.skippedGamesByTid.set(tid, current + amount);
	}

	get(tid: number) {
		return this.skippedGamesByTid.get(tid) ?? 0;
	}

	get size() {
		return this.skippedGamesByTid.size;
	}

	entries() {
		return this.skippedGamesByTid.entries();
	}
}

export type FinalizeContext = {
	teams: MyTeam[];
	teamsByTid: Record<number, MyTeam>;
	settings: NewScheduleGoodSettings;
	teamsGroupedByDid: TeamsGroupedByDid;
	numGamesTargetsByDid: NumGamesTargetsByDid;
	numGamesDiv: number | null;
	numGamesConf: number | null;
};

export type OneGameRemaining = {
	div: Record<number, boolean>;
	conf: Record<number, boolean>;
	other: boolean;
};

// State that gets thrown away and rebuilt every time matchups fail to be made
export type Attempt = {
	tidsEither: TidsEither;
	scheduleCounts: ScheduleCounts;
	allowOneTeamWithOneGameRemaining: OneGameRemaining;

	// Track games between teams where there are somehow 2 "either" matchups (like if there are 3 mandatory games, then one excees), the mandatory games were split 1/1/1 for home/away/either, and then the one excess game also is an either, so make that 2 home and 2 away total - those last 2 games will show up in tidsDoneTemp
	tidsDoneTwoExcess: Matchup[];
	skippedGameCounts: SkippedGameCounts;
};

export type RequiredMatchupsState = {
	scheduleCounts: ScheduleCounts;
	tidsDone: Matchup[]; // tid_home, tid_away

	// home/away not yet set, add to tids later
	tidsEither: TidsEither;

	// Used to track if we've already seen a matchup between two teams, in which case we schedule an "either" game
	tidsEitherTemp: TidsEither;
};
