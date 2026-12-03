import allStar from "./core/allStar/index.ts";
import college from "./core/college/index.ts";
import contractNegotiation from "./core/contractNegotiation/index.ts";
import draft from "./core/draft/index.ts";
import expansionDraft from "./core/expansionDraft/index.ts";
import finances from "./core/finances/index.ts";
import freeAgents from "./core/freeAgents/index.ts";
import game from "./core/game/index.ts";
import headToHead from "./core/headToHead/index.ts";
import league from "./core/league/index.ts";
import phase from "./core/phase/index.ts";
import player from "./core/player/index.ts";
import scouting from "./core/scouting/index.ts";
import season from "./core/season/index.ts";
import team from "./core/team/index.ts";
import trade from "./core/trade/index.ts";
import getAll from "../common/getAll.ts";
import Cache from "./db/Cache.ts";
import connectLeague from "./db/connectLeague.ts";
import connectMeta from "./db/connectMeta.ts";
import { idb } from "./db/idb.ts";
import iterate from "./db/iterate.ts";
import reset from "./db/reset.ts";
import achievement from "./util/achievement.ts";
import g from "./util/g.ts";
import helpers from "./util/helpers.ts";
import local from "./util/local.ts";
import lock from "./util/lock.ts";
import logEvent from "./util/logEvent.ts";
import * as sim from "./util/sim.ts";
import { toUI, toUIWithoutWaiting } from "./util/toUI.ts";
import updatePhase from "./util/updatePhase.ts";
import updatePlayMenu from "./util/updatePlayMenu.ts";
import updateStatus from "./util/updateStatus.ts";
import updateUnreadMessages from "./util/updateUnreadMessages.ts";

// What the worker console exposes as bbgm.*. Only the worker entry imports this, so it can reach every module without joining a cycle.
export const consoleGlobals = {
	allStar,
	college,
	contractNegotiation,
	draft,
	expansionDraft,
	finances,
	freeAgents,
	game,
	headToHead,
	league,
	phase,
	player,
	scouting,
	season,
	team,
	trade,
	Cache,
	connectLeague,
	connectMeta,
	idb,
	getAll,
	iterate,
	reset,
	achievement,
	g,
	helpers,
	local,
	lock,
	logEvent,
	sim,
	toUI,
	toUIWithoutWaiting,
	updatePhase,
	updatePlayMenu,
	updateStatus,
	updateUnreadMessages,
};
