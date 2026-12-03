import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { toUIWithoutWaiting } from "../../util/toUI.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { Game } from "../../../common/types/game.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import { isAllStarGame } from "@fne/football";
import { ensureUserCoach } from "../executive/coach/index.ts";
import { announceGoals, setUserObjectives } from "../executive/owner/index.ts";
import addLastDivRanks from "../season/addLastDivRanks.ts";
import newSchedule from "../season/newSchedule.ts";
import setSchedule from "../season/setSchedule.ts";
import { getFormattedAll } from "../team/getFormatted.ts";

class GameHasYourTeamCache {
	cache: Record<number, boolean> = {};
	userTidCache: Record<number, number> = {};

	getUserTid(season: number) {
		let userTid = this.userTidCache[season];
		if (userTid === undefined) {
			userTid = g.get("userTid", season);
			this.userTidCache[season] = userTid;
		}

		return userTid;
	}

	check(game: Game) {
		const cached = this.cache[game.gid];
		if (cached !== undefined) {
			return cached;
		}

		const userTid = this.getUserTid(game.season);

		const value =
			game.teams[0].tid === userTid || game.teams[1].tid === userTid;
		this.cache[game.gid] = value;

		return value;
	}
}

type SaveOldBoxScores = ReturnType<typeof g.get<"saveOldBoxScores">>;

// If we're saving all box scores in the past N seasons, we can use an IDBKeyRange to avoid event looking at those box scores
const getOldBoxScoreRange = (saveOldBoxScores: SaveOldBoxScores) => {
	if (
		saveOldBoxScores.pastSeasonsType === "all" &&
		saveOldBoxScores.pastSeasons !== "all" &&
		saveOldBoxScores.pastSeasons > 0
	) {
		return IDBKeyRange.upperBound(
			g.get("season") - saveOldBoxScores.pastSeasons,
			true,
		);
	}
};

type BoxScoreType = Exclude<keyof SaveOldBoxScores, "pastSeasons">;

type KeepInputs = {
	game: Game;
	saveOldBoxScores: SaveOldBoxScores;
	gameHasYourTeamCache: GameHasYourTeamCache;
};

const meetsSaveCondition = (type: BoxScoreType, inputs: KeepInputs) => {
	const { saveOldBoxScores, game, gameHasYourTeamCache } = inputs;
	return (
		saveOldBoxScores[type] === "all" ||
		(saveOldBoxScores[type] === "your" && gameHasYourTeamCache.check(game))
	);
};

const isRecentEnough = ({ game, saveOldBoxScores }: KeepInputs) =>
	saveOldBoxScores.pastSeasons === "all" ||
	game.season >= g.get("season") - saveOldBoxScores.pastSeasons;

const hasKeptPlayerFeat = (inputs: KeepInputs) => {
	const { game, saveOldBoxScores, gameHasYourTeamCache } = inputs;
	const userTid = gameHasYourTeamCache.getUserTid(game.season);
	return game.teams.some(
		(t) =>
			t.playerFeat &&
			(saveOldBoxScores.playerFeat === "all" || t.tid === userTid),
	);
};

const KEEP_RULES: [BoxScoreType, (inputs: KeepInputs) => boolean][] = [
	["pastSeasonsType", isRecentEnough],
	["note", ({ game }) => !!game.noteBool],
	["playoffs", ({ game }) => !!game.playoffs],
	["finals", ({ game }) => !!game.finals],
	["playerFeat", hasKeptPlayerFeat],
	[
		"allStar",
		({ game }) => isAllStarGame(game.teams[0].tid, game.teams[1].tid),
	],
];

const shouldKeepGame = (
	game: Game,
	saveOldBoxScores: SaveOldBoxScores,
	gameHasYourTeamCache: GameHasYourTeamCache,
) => {
	const inputs = { game, saveOldBoxScores, gameHasYourTeamCache };
	return KEEP_RULES.some(
		([type, rule]) => meetsSaveCondition(type, inputs) && rule(inputs),
	);
};

// Iterate with full objects in a readonly cursor, and save the deleting for later (happens at the end of phase change, so very soon) because just deleting a bunch of games by their primary key is fast (well, kind of... if you have like 100k games or something it's fairly slow, but that shouldn't happen unless the user does something weird). A readwrite index is slow here in Firefox unless we iterate using openKeyCursor, but that makes it difficult to apply complex logic to deciding when to delete a game.
const deleteGamesNotKept = async (saveOldBoxScores: SaveOldBoxScores) => {
	const gameIndex = idb.league.transaction("games").store.index("season");
	const range = getOldBoxScoreRange(saveOldBoxScores);

	// For performance, not sure how much it actually matters
	const gameHasYourTeamCache = new GameHasYourTeamCache();

	for await (const { value: game } of gameIndex.iterate(range)) {
		if (!shouldKeepGame(game, saveOldBoxScores, gameHasYourTeamCache)) {
			await idb.cache.games.delete(game.gid);
		}
	}
};

const deleteOldBoxScores = async () => {
	const saveOldBoxScores = g.get("saveOldBoxScores");
	if (
		saveOldBoxScores.pastSeasons === "all" &&
		saveOldBoxScores.pastSeasonsType === "all"
	) {
		// Not deleting anything
		return;
	}
	// Extra flush before reading games from IndexedDB, in case there is a game in memory with an added/deleted note
	await idb.cache.flush(["games"]);
	await deleteGamesNotKept(saveOldBoxScores);
};

const askForPersistentStorage = (conditions: Conditions) => {
	if (g.get("season") > g.get("startingSeason") && Math.random() < 0.1) {
		// Not awaited, because nothing depends on it, and if the tab closed before responding, the error would abort this phase change after its work is done but before finalize sets the phase
		toUIWithoutWaiting("requestPersistentStorage", [], conditions);
	}
};

const setUpSchedule = async () => {
	const teams = await getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ["cid", "did"],
		season: g.get("season"),
		active: true,
	});

	await setSchedule(newSchedule(await addLastDivRanks(teams)));
};

// Without this, then there is a race condition creating it on demand in addGame, and some of the first day's games are lost
const createHeadToHeadRow = async () => {
	await idb.cache.headToHeads.put({
		season: g.get("season"),
		regularSeason: {},
		playoffs: {},
	});
};

const seasonPreviewRedirect = () =>
	g.get("season") > g.get("startingSeason")
		? {
				url: helpers.leagueUrl(["season_preview"]),
				text: "View season preview",
			}
		: undefined;

const newPhaseRegularSeason = async (
	conditions: Conditions,
): Promise<PhaseReturn> => {
	await setUpSchedule();
	await deleteOldBoxScores();

	await ensureUserCoach();
	await setUserObjectives();
	await announceGoals();
	await createHeadToHeadRow();

	if (!local.autoPlayUntil) {
		askForPersistentStorage(conditions);
	}

	return {
		redirect: seasonPreviewRedirect(),
		updateEvents: ["playerMovement"],
	};
};

export default newPhaseRegularSeason;
