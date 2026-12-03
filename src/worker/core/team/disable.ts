import { idb } from "../../db/idb.ts";
import { ensureExecutivesSafely } from "../executive/gm/index.ts";
import g from "../../util/g.ts";
import updateStatus from "../../util/updateStatus.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import logEvent from "../../util/logEvent.ts";
import helpers from "../../util/helpers.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Team } from "../../../common/types/team.ts";
import { PHASE } from "../../../common/constants.ts";
import deleteUnreadMessages from "./deleteUnreadMessages.ts";
import { actualPhase } from "../../util/actualPhase.ts";
import { getNumPlayersTradedAwayNormalizedAll } from "../player/getNumPlayersTradedAwayNormalized.ts";
import { choice } from "../../../common/random.ts";
import updateTeamCounts from "./updateTeamCounts.ts";
import deleteLotteryResultIfNoDraftYet from "../draft/deleteLotteryResultIfNoDraftYet.ts";
import genPicks from "../draft/genPicks.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import addToFreeAgents from "../player/addToFreeAgents.ts";

const moveToAnotherTeam = async (tid: number, prevUserTids: number[]) => {
	const newUserTids = prevUserTids.filter((userTid) => userTid !== tid);
	const newUserTid = choice(newUserTids);
	await setGameAttributes({
		userTid: newUserTid,
		userTids: newUserTids,
	});
};

const moveUserOffTeam = async (tid: number, prevUserTids: number[]) => {
	// If there is an unread message from the owner, it's not doing any good now
	await deleteUnreadMessages();

	// If it's multi team mode, just move to another team
	if (prevUserTids.length > 1) {
		await moveToAnotherTeam(tid, prevUserTids);
		return;
	}

	// If it's not multi team mode, then this is similar to being fired
	await setGameAttributes({ gameOver: true });
	await updateStatus();
	await updatePlayMenu();
};

const removeFromUserTids = async (tid: number) => {
	const prevUserTid = g.get("userTid");
	const prevUserTids = g.get("userTids");

	if (tid === prevUserTid) {
		await moveUserOffTeam(tid, prevUserTids);
	} else if (prevUserTids.includes(tid)) {
		const newUserTids = prevUserTids.filter((userTid) => userTid !== tid);
		await setGameAttributes({
			userTids: newUserTids,
		});
	}
};

// Delete draft picks, and return traded ones to original owner
const returnTradedDraftPicks = async (t: Team) => {
	await genPicks();
	const draftPicks = (await idb.cache.draftPicks.getAll()).filter(
		(dp) => dp.tid === t.tid,
	);
	for (const dp of draftPicks) {
		dp.tid = dp.originalTid;
	}
	await idb.cache.draftPicks.putAll(draftPicks);
};

const logDisbandedPlayer = (t: Team, p: Player) => {
	const rosterUrl = helpers.leagueUrl([
		"roster",
		`${t.abbrev}_${t.tid}`,
		g.get("season"),
	]);
	const playerUrl = helpers.leagueUrl(["player", p.pid]);
	logEvent({
		text: `The <a href="${rosterUrl}">${t.region} ${t.name}</a> are disbanding, so <a href="${playerUrl}">${p.firstName} ${p.lastName}</a> will become a free agent.`,
		type: "release",
		tids: [t.tid],
		pids: [p.pid],
		showNotification: false,
		score: 0,
	});
};

const makePlayersFreeAgents = async (t: Team) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", t.tid);

	const numPlayersTradedAwayNormalized =
		await getNumPlayersTradedAwayNormalizedAll();
	for (const p of players) {
		addToFreeAgents(p, numPlayersTradedAwayNormalized, undefined);
		logDisbandedPlayer(t, p);
	}
	await idb.cache.players.putAll(players);
};

// In preseason, need to delete teamSeason and teamStats
const deletePreseasonTeamRows = async (t: Team) => {
	const teamSeason = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsByTidSeason",
		[t.tid, g.get("season")],
	);
	if (teamSeason) {
		await idb.cache.teamSeasons.delete(teamSeason.rid);
	}

	const teamStats = await idb.cache.teamStats.indexGet(
		"teamStatsByPlayoffsTid",
		[false, t.tid],
	);
	if (teamStats) {
		await idb.cache.teamStats.delete(teamStats.rid);
	}
};

const markDisabled = async (tid: number) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error(`Invalid tid ${tid}`);
	}

	t.disabled = true;
	delete t.draftLottery;
	await idb.cache.teams.put(t);
	return t;
};

const logDisbanding = (t: Team) => {
	const url = helpers.leagueUrl(["team_history", `${t.abbrev}_${t.tid}`]);
	logEvent({
		text: `The <a href="${url}">${t.region} ${t.name}</a> are disbanding. All their players will become free agents.`,
		type: "teamContraction",
		tids: [t.tid],
		showNotification: false,
		score: 20,
	});
};

const disable = async (tid: number) => {
	const t = await markDisabled(tid);

	await removeFromUserTids(tid);
	await returnTradedDraftPicks(t);

	// Make all players free agents
	await makePlayersFreeAgents(t);

	if (actualPhase() < PHASE.PLAYOFFS) {
		await deletePreseasonTeamRows(t);
	}

	await deleteLotteryResultIfNoDraftYet();

	await updateTeamCounts();
	await ensureExecutivesSafely();

	logDisbanding(t);
};

export default disable;
