import type { IDBPDatabase } from "@dumbmatter/idb";
import type { LeagueDB } from "../../../../common/leagueDb.ts";
import type {
	Team,
	TeamSeasonWithoutKey,
	TeamStatsWithoutKey,
} from "../../../../common/types/team.ts";
import g from "../../../util/g.ts";
import addDaysToSchedule from "../../season/addDaysToSchedule.ts";

type Tables = {
	db: IDBPDatabase<LeagueDB>;
	teamSeasons: TeamSeasonWithoutKey[];
	teamStats: TeamStatsWithoutKey[];
	teams: Team[];
};

const startTransaction = (db: IDBPDatabase<LeagueDB>) =>
	db.transaction(
		["games", "schedule", "teamSeasons", "teamStats", "teams", "trade"],
		"readwrite",
	);

type Transaction = ReturnType<typeof startTransaction>;

const putRows = <Row>(
	store: { put: (row: Row) => Promise<unknown> },
	rows: Row[],
) => rows.map((row) => store.put(row));

const emptyTradeTeam = (tid: number) => ({
	tid,
	pids: [],
	pidsExcluded: [],
	dpids: [],
	dpidsExcluded: [],
});

const addInitialTrade = async (tx: Transaction) => {
	const tradeStore = tx.objectStore("trade");
	if (await tradeStore.get(0)) {
		return;
	}

	const tid = g.get("userTid");
	await tradeStore.add({
		rid: 0,
		teams: [
			emptyTradeTeam(tid),
			// Load initial trade view with the lowest-numbered non-user team (so, either 0 or 1).
			emptyTradeTeam(tid === 0 ? 1 : 0),
		],
	});
};

// Handle schedule with no "day" property
const addMissingScheduleDays = async (tx: Transaction) => {
	const scheduleStore = tx.objectStore("schedule");
	const schedule = await scheduleStore.getAll();
	if (schedule.every((matchup) => typeof matchup.day === "number")) {
		return [];
	}

	const gamesThisSeason = await tx
		.objectStore("games")
		.index("season")
		.getAll(g.get("season"));
	const updated = addDaysToSchedule(schedule, gamesThisSeason);
	return updated.map((game) => scheduleStore.put(game));
};

/** Writes the teams and their seasons and stats, and the schedule and trade rows that only need small fixes. Active players are not here because some post-processing uses functions that read from the cache. */
export const writeLeagueTables = async ({
	db,
	teamSeasons,
	teamStats,
	teams,
}: Tables) => {
	const tx = startTransaction(db);
	await addInitialTrade(tx);

	// Don't await each put individually, since that is slow when there are many rows
	const promises: Promise<unknown>[] = await addMissingScheduleDays(tx);

	promises.push(
		...putRows(tx.objectStore("teams"), teams),
		...putRows(tx.objectStore("teamSeasons"), teamSeasons),
		...putRows(tx.objectStore("teamStats"), teamStats),
		tx.done,
	);
	await Promise.all(promises);
};
