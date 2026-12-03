import { PHASE, PLAYER } from "../../common/constants.ts";
import {
	decompressStreamIfNecessary,
	emitProgressStream,
	parseJSON,
} from "./leagueFileUpload.ts";
import {
	ensureExecutivesSafely,
	clearEvidenceCaches,
} from "../core/executive/gm/index.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import lock from "../util/lock.ts";
import updatePlayMenu from "../util/updatePlayMenu.ts";
import updateStatus from "../util/updateStatus.ts";
import { toUI, toUIWithoutWaiting } from "../util/toUI.ts";
import logEvent from "../util/logEvent.ts";
import type { Conditions } from "../../common/types/env.ts";
import type { Player } from "../../common/types/player.ts";
import type { Conf, Div } from "../../common/types/gameAttributes.ts";
import type { League } from "../../common/types/league.ts";
import { last } from "@fne/kernel";
import type { NewLeagueTeam } from "../../common/newLeagueTypes.ts";
import type { NewLeagueSettings } from "../../common/settingsTypes.ts";
import getRandomTeams from "./getRandomTeams.ts";
import { randomGmName } from "../core/league/userGm.ts";
import type { LeagueDBStoreNames } from "../../common/leagueDb.ts";
import { beforeLeague } from "../util/beforeView.ts";
import {
	isReleasedContractOwed,
	updateOwedByTids,
} from "../core/contract/index.ts";
import { isCollegePlayer } from "../../common/isCollegePlayer.ts";
import { getNewLeagueLid } from "../util/getNewLeagueLid.ts";
import { setAutoSave } from "../core/league/setAutoSave.ts";
import clone from "../core/league/clone.ts";
import { close } from "../core/league/close.ts";
import { createStream } from "../core/league/createStream/index.ts";
import getName from "../core/league/getName.ts";
import remove from "../core/league/remove.ts";
import setGameAttributes from "../core/league/setGameAttributes.ts";
import swapWorstRoster from "../core/league/swapWorstRoster.ts";
import updateMeta from "../core/league/updateMeta.ts";
import switchTo from "../core/team/switchTo.ts";

const createLeague = async (
	{
		name,
		tid,
		file,
		url,
		shuffleRosters,
		importLid,
		keptKeys,
		confs,
		divs,
		teamsFromInput,
		settings,
		fromFile,
		startingSeasonFromInput,
		leagueCreationID,
	}: {
		name: string;
		tid: number;
		file: File | undefined;
		url: string | undefined;
		shuffleRosters: boolean;
		importLid: number | undefined | null;
		keptKeys: string[];
		confs: Conf[];
		divs: Div[];
		teamsFromInput: NewLeagueTeam[];
		settings: NewLeagueSettings;
		fromFile: Parameters<typeof createStream>[1]["fromFile"];
		startingSeasonFromInput: string | undefined;
		leagueCreationID: string;
	},
	conditions: Conditions,
): Promise<number> => {
	const keys = new Set([
		...keptKeys,
		"startingSeason",
		"version",
	]) as Set<LeagueDBStoreNames>;

	const setLeagueCreationStatus = (status: string) => {
		toUIWithoutWaiting(
			"updateLocal",
			[
				{
					leagueCreation: {
						id: leagueCreationID,
						status,
					},
				},
			],
			conditions,
		);
	};

	setLeagueCreationStatus("Initializing...");

	try {
		let leagueData: ReadableStream | Record<string, unknown>;
		if (file || url) {
			let baseStream: ReadableStream;
			let sizeInBytes: number | undefined;
			if (file) {
				baseStream = file.stream();
				sizeInBytes = file.size;
			} else {
				const response = await fetch(url!);
				if (!response.ok) {
					throw new Error(`HTTP error ${response.status}`);
				}
				baseStream = response.body as ReadableStream;
				const size = response.headers.get("content-length");
				if (size) {
					sizeInBytes = Number(size);
				}
			}

			const stream0 = baseStream;

			// I HAVE NO IDEA WHY THIS LINE IS NEEDED, but without this, Firefox seems to cut the stream off early
			self.stream0 = stream0;

			leagueData = (
				await decompressStreamIfNecessary(
					stream0.pipeThrough(
						emitProgressStream(leagueCreationID, sizeInBytes, conditions),
					),
				)
			)
				.pipeThrough(new TextDecoderStream())
				.pipeThrough(parseJSON());
		} else {
			leagueData = {};
		}

		const lid = importLid ?? (await getNewLeagueLid());

		await createStream(leagueData, {
			conditions,
			confs,
			divs,
			fromFile,
			lid,
			keptKeys: keys,
			name,
			setLeagueCreationStatus,
			settings,
			shuffleRosters,
			startingSeasonFromInput,
			teamsFromInput,
			tid,
		});

		if (settings.giveMeWorstRoster) {
			await swapWorstRoster(false);
		}

		return lid;
	} finally {
		delete self.stream0;

		toUIWithoutWaiting(
			"updateLocal",
			[
				{
					leagueCreation: undefined,
				},
			],
			conditions,
		);
	}
};

const deleteOldData = async (options: {
	boxScores: boolean;
	events: boolean;
	teamStats: boolean;
	teamHistory: boolean;
	retiredPlayersUnnotable: boolean;
	retiredPlayers: boolean;
	playerStatsUnnotable: boolean;
	playerStats: boolean;
}) => {
	const tx = idb.league.transaction(
		[
			"allStars",
			"draftLotteryResults",
			"events",
			"games",
			"headToHeads",
			"teams",
			"teamSeasons",
			"teamStats",
			"players",
		],
		"readwrite",
	);

	if (options.boxScores) {
		tx.objectStore("games").clear();
	}

	if (options.teamHistory) {
		for await (const cursor of tx.objectStore("teamSeasons")) {
			if (cursor.value.season < g.get("season")) {
				await cursor.delete();
			}
		}

		tx.objectStore("draftLotteryResults").clear();

		tx.objectStore("headToHeads").clear();

		for await (const cursor of tx.objectStore("allStars")) {
			if (cursor.value.season < g.get("season")) {
				await cursor.delete();
			}
		}

		for await (const cursor of tx.objectStore("teams")) {
			const t = cursor.value;
			t.retiredJerseyNumbers = [];
			await cursor.update(t);
		}
	}

	if (options.teamStats) {
		for await (const cursor of tx.objectStore("teamStats")) {
			if (cursor.value.season < g.get("season")) {
				await cursor.delete();
			}
		}
	}

	// Retired players who are still owed money by a team that released them are kept, because their contracts still count in payroll
	if (options.retiredPlayers) {
		for await (const cursor of tx
			.objectStore("players")
			.index("tid")
			.iterate(PLAYER.RETIRED)) {
			if (!cursor.value.owedByTids) {
				await cursor.delete();
			}
		}
	} else if (options.retiredPlayersUnnotable) {
		for await (const cursor of tx
			.objectStore("players")
			.index("tid")
			.iterate(PLAYER.RETIRED)) {
			const p = cursor.value;
			if (
				p.awards.length === 0 &&
				!p.statsTids.includes(g.get("userTid")) &&
				!p.owedByTids
			) {
				await cursor.delete();
			}
		}
	}

	const deletePlayerStats = (p: Player) => {
		let updated = false;
		if (p.ratings.length > 1) {
			updated = true;
			const latestSeason = last(p.ratings).season;
			p.ratings = p.ratings.filter(
				(row) => row.season >= latestSeason,
			) as Player["ratings"];
		}
		if (p.stats.length > 0) {
			updated = true;
			let latestSeason = g.get("season");
			if (g.get("phase") === PHASE.PRESEASON) {
				latestSeason -= 1;
			}
			p.stats = p.stats.filter((row) => row.season >= latestSeason);
		}
		if (p.injuries.length > 0) {
			if (
				p.injuries.length >= 1 &&
				(p.injury.gamesRemaining > 0 || p.injury.type !== "Healthy")
			) {
				if (p.injuries.length > 1) {
					p.injuries = [p.injuries.at(-1)!];
					updated = true;
				}
			} else {
				p.injuries = [];
				updated = true;
			}
		}
		// Keep the last contract, even if it's expiring and already fully paid, because it still matters until it's replaced (payroll, rookie contracts for re-signing). Also keep released contracts that are still owed.
		const lastContract = p.contracts.at(-1);
		const contracts = p.contracts.filter(
			(contract) =>
				contract === lastContract || isReleasedContractOwed(contract),
		);
		if (contracts.length < p.contracts.length) {
			p.contracts = contracts;

			// A released contract that was fully paid after the regular season can be removed before clearPaidReleasedContracts runs
			updateOwedByTids(p);

			updated = true;
		}

		if (updated) {
			return p;
		}
	};

	if (options.playerStats) {
		for await (const cursor of tx.objectStore("players")) {
			const p = cursor.value;
			if (isCollegePlayer(p)) {
				continue;
			}
			const p2 = deletePlayerStats(p);
			if (p2) {
				await cursor.update(p2);
			}
		}
	} else if (options.playerStatsUnnotable) {
		for await (const cursor of tx.objectStore("players")) {
			const p = cursor.value;
			if (isCollegePlayer(p)) {
				continue;
			}
			if (p.awards.length === 0 && !p.statsTids.includes(g.get("userTid"))) {
				const p2 = deletePlayerStats(p);
				if (p2) {
					await cursor.update(p2);
				}
			}
		}
	}

	if (options.events) {
		tx.objectStore("events").clear();
	}

	await tx.done;

	// Without this, cached values will still exist
	await idb.cache.fill();

	if (options.events) {
		clearEvidenceCaches();
	}
};

const discardUnsavedProgress = async () => {
	const lid = g.get("lid");
	await close();
	await beforeLeague(lid);
};

const getLeagueName = () => {
	return getName();
};

const getLeagues = () => {
	return idb.meta.getAll("leagues");
};

const cloneLeague = async (lid: number) => {
	const name = await clone(lid);
	await toUI("realtimeUpdate", [["leagues"]]);
	return name;
};

const removeLeague = async (lid: number) => {
	await remove(lid);
	await toUI("realtimeUpdate", [["leagues"]]);
};

const switchTeam = async (tid: number, conditions: Conditions) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid tid");
	}

	const userTid = g.get("userTid");
	if (userTid !== tid) {
		await switchTo(tid);
		await updateStatus();
		await updatePlayMenu();
	}

	if (g.get("otherTeamsWantToHire")) {
		await setGameAttributes({
			otherTeamsWantToHire: false,
		});
		await updateStatus();
		await updatePlayMenu();
	}

	const expansionDraft = g.get("expansionDraft");
	if (
		g.get("phase") === PHASE.EXPANSION_DRAFT &&
		expansionDraft.phase === "protection" &&
		expansionDraft.allowSwitchTeam
	) {
		await setGameAttributes({
			expansionDraft: {
				...expansionDraft,
				allowSwitchTeam: false,
			},
		});

		if (userTid !== tid) {
			logEvent(
				{
					saveToDb: false,
					text: `You are now the GM of a new expansion team, the ${t.region} ${t.name}!`,
					type: "info",
				},
				conditions,
			);
		}
	}
};

const updateLeague = async ({
	lid,
	obj,
}: {
	lid: number;
	obj: Partial<League>;
}) => {
	await updateMeta(obj, lid, true);
	await toUI("realtimeUpdate", [["leagues"]]);
};

const updateMultiTeamMode = async (gameAttributes: {
	userTids: number[];
	userTid?: number;
}) => {
	await setGameAttributes(gameAttributes);
	await ensureExecutivesSafely();

	await updateMeta();

	await toUI("realtimeUpdate", [["gameAttributes"]]);
};

// Marks the worker as busy (which spins the logo in the UI) while function runs. For slow things.
const whileWorkerBusy =
	<Args extends unknown[], Return>(cb: (...args: Args) => Promise<Return>) =>
	(...args: Args) =>
		lock.whileWorkerBusy(() => cb(...args));

export const leagueApi = {
	createLeague: whileWorkerBusy(createLeague),
	cloneLeague: whileWorkerBusy(cloneLeague),
	removeLeague,
	deleteOldData: whileWorkerBusy(deleteOldData),
	discardUnsavedProgress,
	getLeagueName,
	getLeagues,
	updateLeague,
	setAutoSave,
	switchTeam,
	updateMultiTeamMode,
	getRandomTeams,
	randomGmName,
};

type LeagueApi = typeof leagueApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends LeagueApi {}
}
