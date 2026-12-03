import { PLAYER } from "../common/constants.ts";
import type { CollegeCareer, CollegeTeam } from "@fne/college";
import type { Player, PlayerWithoutKey } from "../common/types/player.ts";
import { commitPending, stagePlayers } from "../worker/core/college/io/db.ts";
import { buildEngineTeam } from "../worker/core/college/ports/engineTeam.ts";
import {
	IDENTITY_VIEW,
	positionMeans,
	PLAN_POSITIONS,
	type Depth,
} from "@fne/college";
import loadTeams from "../worker/core/game/loadTeams.ts";
import college from "../worker/core/college/index.ts";
import { idb } from "../worker/db/idb.ts";
import g from "../worker/util/g.ts";
import generate from "../worker/core/player/generate.ts";

const FRESHMAN_AGE = 19;
const SEASONS_UNTIL_DRAFT = 3;

const career = (season: number): CollegeCareer => ({
	ctid: 0,
	intakeSeason: season,
	seasonsPlayed: 0,
	redshirted: false,
	stars: 3,
	transfers: [],
	seasons: [],
	awards: [],
});

export const makeCollegeRow = (
	season: number,
	overrides: Partial<PlayerWithoutKey> = {},
): PlayerWithoutKey => ({
	...generate(
		PLAYER.COLLEGE,
		FRESHMAN_AGE,
		season + SEASONS_UNTIL_DRAFT,
		false,
	),
	collegeCareer: career(season),
	...overrides,
});

export const storeCollegeRows = async (rows: PlayerWithoutKey[]) => {
	const pids = await stagePlayers(rows);
	await commitPending();
	return pids;
};

const STALE_SEASONS = 2;
const DRAFT_YEAR_OFFSETS = [SEASONS_UNTIL_DRAFT - 1, 0, -STALE_SEASONS];
const FLAGGED_EVERY = 10;
const FRESHMAN_JUMP = 30;

export const withDraftYear = (row: PlayerWithoutKey, year: number) => ({
	...row,
	draft: { ...row.draft, year },
});

// A big jump between two seasons, the kind a player makes in college and no pro ever does
const withFreshmanYear = (row: PlayerWithoutKey): PlayerWithoutKey => {
	const current = row.ratings.at(-1)!;
	const freshman = {
		...current,
		season: current.season - 1,
		ovr: current.ovr - FRESHMAN_JUMP,
	};
	return { ...row, ratings: [freshman, current] };
};

// Every way a college row could slip into a pro view: draft years ahead, current and stale, a rating history, and a share with a note and a watch flag
const variedRow = (index: number, season: number) => {
	const offset = DRAFT_YEAR_OFFSETS[index % DRAFT_YEAR_OFFSETS.length]!;
	const flags =
		index % FLAGGED_EVERY === 0
			? ({ note: "college", noteBool: 1, watch: 1 } as const)
			: {};
	const row = withFreshmanYear(makeCollegeRow(season, flags));
	return withDraftYear(row, season + offset);
};

// Drawn from a stream of their own, so making them does not move the pro stream
export const makeCollegeRows = (count: number, season: number, seed: number) =>
	college.withSeededStream(seed, () =>
		Array.from({ length: count }, (_, index) => variedRow(index, season)),
	);

// An engine team built by the college builder from a pro roster of the generated calibration league, for tests that need a full, legal team
export const engineTeamFromProRoster = async (
	tid: number,
	view = IDENTITY_VIEW,
) => {
	const loaded = (await loadTeams([tid], {}))[tid] as unknown as {
		depth: Record<string, number[]>;
	};
	const players: Player[] = await idb.cache.players.indexGetAll(
		"playersByTid",
		tid,
	);
	return buildEngineTeam({
		team: { ctid: tid } as CollegeTeam,
		players,
		depth: Object.fromEntries(
			PLAN_POSITIONS.map((pos) => [pos, loaded.depth[pos]!]),
		) as Depth,
		season: g.get("season"),
		view,
		means: positionMeans(players),
	});
};
