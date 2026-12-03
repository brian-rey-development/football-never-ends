import type {
	Player,
	ScoutingEstimateSnapshot,
	ScoutingReport,
} from "../../../common/types/player.ts";
import { orderBy } from "../../../common/utils.ts";
import { last } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import {
	getScoutingLevel,
	getUserEstimate,
	loadScoutingLevels,
} from "./estimate/levels.ts";
import { collegePidsOf, readCollegeScoutables } from "./collegeRows.ts";
import { getRequestBlock, isScoutingEnabled } from "./requests.ts";
import { getCapacity, getTeamScouting } from "./state.ts";

const loadUserTeam = async () => {
	const tid = g.get("userTid");
	await loadScoutingLevels([tid]);
	return {
		tid,
		t: await idb.cache.teams.get(tid),
		level: getScoutingLevel(tid),
	};
};

const reportsOf = (p: Player, tid: number) =>
	(p.scoutingReports ?? []).filter((r) => r.tid === tid);

const describePlayer = (p: Player) => {
	const row = last(p.ratings);
	const estimate = getUserEstimate(p, row, { ovrs: false });
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos: row.pos,
		age: g.get("season") - p.born.year,
		tid: p.tid,
		ovr: estimate.ovr,
		ovrRange: estimate.ovrRange!,
		pot: estimate.potVisible ? estimate.pot : undefined,
		potRange: estimate.potRange,
	};
};

const describeReport = (p: Player, report: ScoutingReport) => ({
	...describePlayer(p),
	season: report.season,
	phase: report.phase,
	deliveredSeason: report.deliveredSeason,
	deliveredPhase: report.deliveredPhase,
	precision: report.precision,
	text: report.text,
	before: report.before as ScoutingEstimateSnapshot,
	after: report.after as ScoutingEstimateSnapshot,
});

// What the player page needs to show his scouting status and offer a request
export const getPlayerSummary = async (p: Player) => {
	const { tid, t, level } = await loadUserTeam();
	const scouting = getTeamScouting(t);
	const reports = reportsOf(p, tid);
	const latest = reports.at(-1);
	const estimate = getUserEstimate(p, last(p.ratings), { ovrs: false });
	const block = getRequestBlock(p, p.pid, { tid, scouting, level });
	return {
		enabled: isScoutingEnabled(),
		potVisible: estimate.potVisible,
		ownPlayer: p.tid === tid,
		reports: reports.length,
		precision: reports.reduce((sum, r) => sum + r.precision, 0),
		pending: scouting.pending.some((req) => req.pid === p.pid),
		canRequest: block === undefined,
		blockedReason: block,
		capacity: getCapacity(scouting, level),
		latest: latest ? describeReport(p, latest) : undefined,
	};
};

// The request state of many players at once, for lists that offer a report on every row
export const getRequestStates = async (players: Player[]) => {
	const { tid, t, level } = await loadUserTeam();
	const scouting = getTeamScouting(t);
	const stateOf = (p: Player) => ({
		pending: scouting.pending.some((req) => req.pid === p.pid),
		reports: reportsOf(p, tid).length,
		block: getRequestBlock(p, p.pid, { tid, scouting, level }),
	});
	return {
		enabled: isScoutingEnabled(),
		capacity: getCapacity(scouting, level),
		states: new Map(players.map((p) => [p.pid, stateOf(p)])),
	};
};

const loadScoutablePlayers = async (
	scouting: ReturnType<typeof getTeamScouting>,
) => {
	const cached = await idb.cache.players.getAll();
	const inCache = new Set(cached.map((p) => p.pid));
	const inCollege = await readCollegeScoutables(
		collegePidsOf(scouting).filter((pid) => !inCache.has(pid)),
	);
	return [...cached, ...inCollege];
};

const describePending = (
	scouting: ReturnType<typeof getTeamScouting>,
	players: Player[],
) => {
	const byPid = new Map(players.map((p) => [p.pid, p]));
	return scouting.pending.flatMap((req) => {
		const p = byPid.get(req.pid);
		return p
			? [{ ...describePlayer(p), season: req.season, phase: req.phase }]
			: [];
	});
};

const describeDelivered = (players: Player[], tid: number) => {
	const delivered = players.flatMap((p) =>
		reportsOf(p, tid).map((report) => describeReport(p, report)),
	);
	// Reversed first so the stable sort puts the newer of two reports delivered in the same phase first
	return orderBy(
		delivered.toReversed(),
		["deliveredSeason", "deliveredPhase"],
		["desc", "desc"],
	);
};

// Everything the scouting reports page needs
export const getOverview = async () => {
	const { tid, t, level } = await loadUserTeam();
	const scouting = getTeamScouting(t);
	const players = await loadScoutablePlayers(scouting);

	return {
		enabled: isScoutingEnabled(),
		level,
		capacity: getCapacity(scouting, level),
		season: g.get("season"),
		phase: g.get("phase"),
		pending: describePending(scouting, players),
		reports: describeDelivered(players, tid),
	};
};
