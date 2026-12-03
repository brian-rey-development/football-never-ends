import { PHASE } from "../../common/constants.ts";
import { ALL_STAR_GAME_TIDS, isAllStarGame } from "@fne/football";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import updatePlayMenu from "../util/updatePlayMenu.ts";
import { toUI } from "../util/toUI.ts";
import type { Conditions } from "../../common/types/env.ts";
import type { ScheduleGameWithoutKey } from "../../common/types/game.ts";
import type { AllStarPlayer } from "../../common/types/allStar.ts";
import { initUILocalGames } from "../util/initUILocalGames.ts";
import { updatePlayerAwards } from "../core/awards/awardsByPlayer.ts";
import getSchedule from "../core/season/getSchedule.ts";

const allStarDraftSetPlayers = async (
	players: {
		teams: [AllStarPlayer[], AllStarPlayer[]];
		remaining: AllStarPlayer[];
	},
	conditions: Conditions,
) => {
	const allStars = await idb.cache.allStars.get(g.get("season"));
	if (allStars) {
		const prevPids = [
			...allStars.teams[0],
			...allStars.teams[1],
			...allStars.remaining,
		].map((p) => p.pid);

		const newPlayers = [
			...players.teams[0],
			...players.teams[1],
			...players.remaining,
		];

		const newPids = newPlayers.map((p) => p.pid);

		const pidsToDelete = prevPids.filter((pid) => !newPids.includes(pid));

		// Delete old awards
		const awardsToDelete = pidsToDelete.map((pid) => ({
			pid,
			award: { type: "All-Star" },
		}));

		// Add new awards
		const awardsToSave = newPlayers
			.filter((p) => !prevPids.includes(p.pid))
			.map((p) => ({
				pid: p.pid,
				tid: p.tid,
				name: p.name,
				award: { type: "All-Star" },
			}));
		await updatePlayerAwards({
			awardsToDelete,
			awardsToSave,
			logEventInfo: {
				conditions,
			},
			season: g.get("season"),
		});

		// Save new All-Stars
		allStars.teams = players.teams;
		allStars.remaining = players.remaining;
		await idb.cache.allStars.put(allStars);

		await toUI("realtimeUpdate", [["playerMovement"]]);
	}
};

const allStarGameNow = async () => {
	const currentPhase = g.get("phase");
	if (
		currentPhase !== PHASE.REGULAR_SEASON &&
		currentPhase !== PHASE.AFTER_TRADE_DEADLINE
	) {
		return;
	}

	let schedule = (await getSchedule()).map((game) => {
		const newGame: ScheduleGameWithoutKey = {
			...game,
		};
		// Delete gid, so ASG added to beginning will be in order
		delete newGame.gid;
		return newGame;
	});

	// Does ASG exist in schedule? If so, delete it.
	schedule = schedule.filter(
		(game) => !isAllStarGame(game.homeTid, game.awayTid),
	);

	// Add 1 to each day, so we can fit in ASG
	for (const game of schedule) {
		game.day += 1;
	}

	// Add new ASG to front of schedule, and adjust days
	schedule.unshift({
		homeTid: ALL_STAR_GAME_TIDS[0],
		awayTid: ALL_STAR_GAME_TIDS[1],
		day: schedule[0] ? schedule[0].day - 1 : 0,
	});

	await idb.cache.schedule.clear();
	await idb.cache.schedule.addAll(schedule);

	await initUILocalGames();
	await updatePlayMenu();
	await toUI("realtimeUpdate", [["gameSim"]]);
};

export const allStarsApi = {
	allStarDraftSetPlayers,
	allStarGameNow,
};

type AllStarsApi = typeof allStarsApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends AllStarsApi {}
}
