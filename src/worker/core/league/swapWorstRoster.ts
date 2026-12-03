import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import logEvent from "../../util/logEvent.ts";
import { getTeamOvr } from "../../views/newTeam.ts";
import { orderBy } from "../../../common/utils.ts";
import type { Player } from "../../../common/types/player.ts";
import genJerseyNumber from "../player/genJerseyNumber.ts";
import setJerseyNumber from "../player/setJerseyNumber.ts";

const getActiveTeamOvrs = async () => {
	const teams = g
		.get("teamInfoCache")
		.map((t, tid) => {
			return {
				tid,
				disabled: t.disabled,
				ovr: -Infinity,
			};
		})
		.filter((t) => !t.disabled);

	for (const t of teams) {
		t.ovr = await getTeamOvr(t.tid);
	}

	return teams;
};

type RosterMove = {
	newTid: number;
	oldTid: number;
	players: Player[];
	userTid: number;
	addSisyphusLogs: boolean;
};

const logSisyphusMove = async (p: Player, move: RosterMove) => {
	const { newTid, oldTid } = move;
	await logEvent({
		type: "sisyphus",
		showNotification: false,
		pids: [p.pid],
		tids: [newTid, oldTid],
		wonTitle: move.userTid === oldTid,
	});

	p.transactions ??= [];
	p.transactions.push({
		season: g.get("season"),
		phase: g.get("phase"),
		tid: newTid,
		type: "sisyphus",
		fromTid: oldTid,
	});
};

const moveRosterToTeam = async (move: RosterMove) => {
	for (const p of move.players) {
		p.tid = move.newTid;

		if (move.addSisyphusLogs) {
			await logSisyphusMove(p, move);
		}
	}

	await idb.cache.players.putAll(move.players);
};

// Check for retired jersey numbers (would be more efficient to get retiredJerseyNumbers once per team and check before calling genJerseyNumber, but oh well)
const regenerateJerseyNumbers = async (players: Player[]) => {
	for (const p of players) {
		if (p.jerseyNumber !== undefined) {
			setJerseyNumber(p, await genJerseyNumber(p));
		}
	}
};

const swapRosters = async (
	userTid: number,
	worstTid: number,
	addSisyphusLogs: boolean,
) => {
	const userTeam = await idb.cache.players.indexGetAll("playersByTid", userTid);
	const worstTeam = await idb.cache.players.indexGetAll(
		"playersByTid",
		worstTid,
	);

	const move = (newTid: number, oldTid: number, players: Player[]) =>
		moveRosterToTeam({ newTid, oldTid, players, userTid, addSisyphusLogs });
	await move(userTid, worstTid, worstTeam);
	await move(worstTid, userTid, userTeam);
	await regenerateJerseyNumbers([...userTeam, ...worstTeam]);
};

// Swap the user's roster with the roster of the worst team in the league, by ovr
const swapWorstRoster = async (addSisyphusLogs: boolean) => {
	const teamsSorted = orderBy(await getActiveTeamOvrs(), "ovr", "asc");
	const userTid = g.get("userTid");
	const worstTid = teamsSorted[0]!.tid;
	if (userTid === worstTid) {
		return { swappedTid: undefined };
	}

	await swapRosters(userTid, worstTid, addSisyphusLogs);
	return { swappedTid: worstTid };
};

export default swapWorstRoster;
