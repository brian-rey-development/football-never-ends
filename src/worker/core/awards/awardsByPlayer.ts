import fastDeepEqual from "fast-deep-equal";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import type {
	AwardInfoIndividual,
	PlayerAward,
	PlayerAwardBuiltIn,
} from "../../../common/types/awards.ts";
import type {
	Conditions,
	DistributiveOmit,
} from "../../../common/types/env.ts";
import type { Player } from "../../../common/types/player.ts";
import type { PlayerStatType } from "../../../common/types/playerFormat.ts";
import addAward from "../player/addAward.ts";
import { formatPlayerAwardName } from "../../../common/awards.ts";
import { getGroupPrefix } from "./prefixes.ts";
import getLeaderRequirements from "../season/getLeaderRequirements.ts";
import {
	GamesPlayedCache,
	getCategoryRequirementFactors,
	playerMeetsCategoryRequirements,
} from "../season/leaderCategories.ts";
import { leaderAwardCategories } from "../../../common/awards.ts";
import type { getPlayers } from "./getPlayers.ts";
import { groupByUnique } from "../../../common/utils.ts";
import type { processAwards } from "./processAwards.ts";

type AwardByPlayer = {
	pid: number;
	tid: number;
	name: string;
	award: DistributiveOmit<PlayerAward, "season">;
};

const getAwardEventDescription = (
	p: AwardByPlayer,
	season: number,
	allStarGID: number | undefined,
) => {
	if (p.award.type?.includes("Leader")) {
		return {
			text: `led the league in ${p.award.type
				.replace("League ", "")
				.replace(" Leader", "")
				.toLowerCase()}.`,
			score: 10,
		};
	}
	if (p.award.type === "All-Star") {
		return { text: "made the All-Star team.", score: 10 };
	}
	if (p.award.type === "All-Star MVP") {
		return {
			text: `won the <a href="${helpers.leagueUrl([
				"game_log",
				"special",
				season,
				allStarGID,
			])}">All-Star MVP</a> award.`,
			score: 10,
		};
	}
	if (p.award.type === undefined && p.award.numTeams !== undefined) {
		// Team awards - arguably should have formatAwardNamePrefix here too, idk
		const groupPrefix = getGroupPrefix(p.award, season);
		return {
			text: `made the ${formatPlayerAwardName(p.award, { groupPrefix })}.`,
			score: 10,
		};
	}
	if (p.award.type !== undefined || p.award.rank === 1) {
		const groupPrefix =
			p.award.type === undefined ? getGroupPrefix(p.award, season) : undefined;
		return {
			text: `won the ${formatPlayerAwardName(p.award, { groupPrefix })} award.`,
			score: 20,
		};
	}
};

const logEventAwardsByPlayer = ({
	p,
	conditions,
	season,
	allStarGID,
}: {
	p: AwardByPlayer;
	conditions: Conditions;
	season: number;
	allStarGID?: number;
}) => {
	const description = getAwardEventDescription(p, season, allStarGID);
	if (!description) {
		return;
	}

	// None of this stuff needs to block, it's just notifications
	const text = `<a href="${helpers.leagueUrl(["player", p.pid])}">${
		p.name
	}</a> (<a href="${helpers.leagueUrl([
		"roster",
		`${g.get("teamInfoCache")[p.tid]?.abbrev}_${p.tid}`,
		g.get("season"),
	])}">${g.get("teamInfoCache")[p.tid]?.abbrev}</a>) ${description.text}`;

	void logEvent(
		{
			type: "award",
			text,
			showNotification: false,
			pids: [p.pid],
			tids: [p.tid],
			score: description.score,
		},
		conditions,
	);
};

type AwardChanges = {
	toDelete: Pick<AwardByPlayer, "pid" | "award">[] | undefined;
	toSave: AwardByPlayer[] | undefined;
};

const groupAwardChangesByPid = (
	awardsToDelete: Pick<AwardByPlayer, "pid" | "award">[],
	awardsToSave: AwardByPlayer[],
) => {
	const toDeleteByPid = Map.groupBy(awardsToDelete, (award) => award.pid);
	const toSaveByPid = Map.groupBy(awardsToSave, (award) => award.pid);
	const allPids = new Set([...toDeleteByPid.keys(), ...toSaveByPid.keys()]);

	const awardsByPid = new Map<number, AwardChanges>();
	for (const pid of allPids) {
		const toDelete = toDeleteByPid.get(pid);
		const toSave = toSaveByPid.get(pid);

		if (toDelete && toSave) {
			// Remove any awards that are equal in both arrays, so deleting/adding is noop - maybe saves reading a player from disk
			const toDeleteFiltered = toDelete.filter(
				(award) => !toSave.some((award2) => fastDeepEqual(award, award2)),
			);
			const toSaveFiltered = toSave.filter(
				(award) => !toDelete.some((award2) => fastDeepEqual(award, award2)),
			);
			if (toDeleteFiltered.length > 0 || toSaveFiltered.length > 0) {
				awardsByPid.set(pid, {
					toDelete: toDeleteFiltered,
					toSave: toSaveFiltered,
				});
			}
		} else {
			awardsByPid.set(pid, {
				toDelete,
				toSave,
			});
		}
	}
	return awardsByPid;
};

type LogEventInfo = {
	conditions: Conditions;
	allStarGID?: number;
};

const applyAwardChanges = (
	p: Player,
	{ toDelete, toSave }: AwardChanges,
	season: number,
	logEventInfo: LogEventInfo | undefined,
) => {
	p.awards = p.awards.filter((award) => {
		if (award.season !== season) {
			return true;
		}

		// Delete this award if it matches any of toDelete
		if (toDelete) {
			for (const { award: awardToDelete } of toDelete) {
				if (fastDeepEqual({ ...awardToDelete, season }, award)) {
					return false;
				}
			}
		}

		return true;
	});

	if (toSave) {
		for (const row of toSave) {
			addAward(p, {
				...row.award,
				season,
			});
			if (logEventInfo) {
				logEventAwardsByPlayer({
					p: row,
					season,
					...logEventInfo,
				});
			}
		}
	}
};

export const updatePlayerAwards = async ({
	awardsToDelete,
	awardsToSave,
	logEventInfo,
	season,
}: {
	awardsToDelete: Pick<AwardByPlayer, "pid" | "award">[];
	awardsToSave: AwardByPlayer[];
	logEventInfo?: LogEventInfo;
	season: number;
}) => {
	const awardsByPid = groupAwardChangesByPid(awardsToDelete, awardsToSave);

	const playersToSave = [];

	for (const [pid, changes] of awardsByPid) {
		const p = await idb.merged.players.get(pid);
		if (p) {
			applyAwardChanges(p, changes, season, logEventInfo);
			playersToSave.push(p);
		}
	}

	await idb.cache.players.putAll(playersToSave);
};

type LeaguePlayers = Awaited<ReturnType<typeof getPlayers>>["players"];

const findLeaders = ({
	players,
	statInfo,
	gamesPlayedCache,
	requirementFactors,
	season,
}: {
	players: LeaguePlayers;
	statInfo: Parameters<typeof playerMeetsCategoryRequirements>[0]["cat"];
	gamesPlayedCache: GamesPlayedCache;
	requirementFactors: ReturnType<typeof getCategoryRequirementFactors>;
	season: number;
}) => {
	const statType: PlayerStatType = "totals";
	let leaders: LeaguePlayers = [];
	let leaderValue = statInfo.sortAscending ? Infinity : -Infinity;
	for (const p of players) {
		const playerValue = p.currentStats.regularSeason?.[statInfo.stat];

		const pass = playerMeetsCategoryRequirements({
			career: false,
			cat: statInfo,
			gamesPlayedCache,
			requirementFactors,
			p,
			playerStats: p.currentStats.regularSeason ?? {},
			seasonType: "regularSeason",
			season,
			statType,
		});

		if (pass) {
			if (
				statInfo.sortAscending
					? playerValue < leaderValue
					: playerValue > leaderValue
			) {
				leaders = [p];
				leaderValue = playerValue;
			} else if (playerValue === leaderValue) {
				leaders.push(p);
			}
		}
	}
	return leaders;
};

export const getLeagueLeaderAwards = async (
	players: LeaguePlayers,
	season: number,
) => {
	const requirements = getLeaderRequirements();

	const gamesPlayedCache = new GamesPlayedCache();
	const requirementFactors = getCategoryRequirementFactors();
	await gamesPlayedCache.loadSeasons([season], false);

	const awardsByPlayer: AwardByPlayer[] = [];

	for (const { stat, name } of leaderAwardCategories) {
		if (!requirements[stat]) {
			throw new Error(`Missing leader requirements for ${stat}`);
		}

		const statInfo = {
			stat,
			...requirements[stat],
		};

		const leaders = findLeaders({
			players,
			statInfo,
			gamesPlayedCache,
			requirementFactors,
			season,
		});

		for (const p of leaders) {
			awardsByPlayer.push({
				pid: p.pid,
				tid: p.tid,
				name: p.name,
				award: { type: name },
			});
		}
	}

	return awardsByPlayer;
};

type ProcessAwardsReturn = Awaited<ReturnType<typeof processAwards>>;
type RealizedAward = ProcessAwardsReturn["realizedAwards"][number][number];
type PlayerNames = Record<number, { name: string; pid: number }>;
type CommonAwardFields = Pick<
	PlayerAwardBuiltIn,
	"group" | "index" | "name" | "shortName"
>;

const getIndividualAwardsByPlayer = (
	award: Extract<RealizedAward, { numTeams?: undefined }>,
	common: CommonAwardFields,
	playersByPid: PlayerNames,
) => {
	const awardsByPlayer: AwardByPlayer[] = [];
	for (const [i, { pid, tid }] of award.winner.entries()) {
		if (pid === undefined) {
			continue;
		}
		const extra: {
			actAs?: AwardInfoIndividual["actAs"];
		} = {};
		if (award.actAs !== undefined) {
			extra.actAs = award.actAs;
		}

		const p = playersByPid[pid];

		awardsByPlayer.push({
			pid,
			tid,
			name: p?.name ?? "???",
			award: {
				...common,
				...extra,
				rank: i + 1, // Rank in "voting"
			},
		});
	}
	return awardsByPlayer;
};

const getTeamAwardsByPlayer = (
	award: Extract<RealizedAward, { numTeams: number }>,
	common: CommonAwardFields,
	playersByPid: PlayerNames,
) => {
	const awardsByPlayer: AwardByPlayer[] = [];
	for (const [i, team] of award.winner.entries()) {
		for (const { pid, tid } of team) {
			if (pid === undefined) {
				continue;
			}
			const p = playersByPid[pid]!;

			awardsByPlayer.push({
				pid,
				tid,
				name: p.name,
				award: {
					...common,
					rank: i + 1, // Team number
					numTeams: award.numTeams,
				},
			});
		}
	}
	return awardsByPlayer;
};

export const getAwardsByPlayer = (
	realizedAwards: ProcessAwardsReturn["realizedAwards"][number],
	players: {
		name: string;
		pid: number;
	}[],
) => {
	const playersByPid = groupByUnique(players, "pid");
	const awardsByPlayer: AwardByPlayer[] = [];
	for (const [index, award] of realizedAwards.entries()) {
		const common: CommonAwardFields = {
			name: award.name,
			shortName: award.shortName,
			index,
		};

		if (award.group && award.group.type !== "playoffSeries") {
			common.group = award.group;
		}

		if (award.numTeams === undefined) {
			awardsByPlayer.push(
				...getIndividualAwardsByPlayer(award, common, playersByPid),
			);
		} else {
			awardsByPlayer.push(
				...getTeamAwardsByPlayer(award, common, playersByPid),
			);
		}
	}

	return awardsByPlayer;
};
