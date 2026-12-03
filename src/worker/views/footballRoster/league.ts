import { meanOr } from "@fne/kernel";
import {
	POSITION_COUNTS,
	type RosterSide,
	type RosterSlot,
	getPositionConfig,
} from "@fne/football";
import type { PlayerRatings } from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import { getContractSummary } from "../../core/contract/index.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { startersAt } from "../footballProfile/estimates.ts";
import { getUserEstimate } from "../../core/scouting/estimate/levels.ts";
const ESTIMATE_ONLY = { ovrs: false, intervals: false };

const SIDE: Record<string, RosterSide> = {
	QB: "offense",
	RB: "offense",
	WR: "offense",
	TE: "offense",
	OL: "offense",
	DL: "defense",
	LB: "defense",
	CB: "defense",
	S: "defense",
	K: "special",
	P: "special",
};

type LeagueRow = { tid: number; pos: string; ovr: number; salary: number };

const lastRow = (p: Player) => p.ratings.at(-1) as PlayerRatings;

const leagueRows = async (): Promise<LeagueRow[]> => {
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	return players.map((p) => ({
		tid: p.tid,
		pos: lastRow(p).pos,
		ovr: getUserEstimate(p, lastRow(p), ESTIMATE_ONLY).ovr,
		salary: getContractSummary(p)?.amount ?? 0,
	}));
};

const topOf = (rows: LeagueRow[], pos: string) =>
	rows.toSorted((a, b) => b.ovr - a.ovr).slice(0, startersAt(pos));

const roundedAverage = (rows: LeagueRow[]) =>
	rows.length > 0
		? Math.round(
				meanOr(
					rows.map((row) => row.ovr),
					0,
				),
			)
		: undefined;

// Averaged over the teams' starters as the user's scouts see them, so the reference carries the same uncertainty as the roster
const starterOvr = (rows: LeagueRow[], pos: string) => {
	const byTeam = Map.groupBy(rows, (row) => row.tid);
	return roundedAverage(
		[...byTeam.values()].flatMap((list) => topOf(list, pos)),
	);
};

const teamStarterOvr = (rows: LeagueRow[], pos: string, tid: number) =>
	roundedAverage(
		topOf(
			rows.filter((row) => row.tid === tid),
			pos,
		),
	);

// Every other team counts, including those with nobody at the position, so the average is per team and not per spender
const otherTeamsSpending = (rows: LeagueRow[], tid: number) => {
	const others = Math.max(1, g.get("numActiveTeams") - 1);
	const total = rows
		.filter((row) => row.tid !== tid)
		.reduce((sum, row) => sum + row.salary, 0);
	return total / others;
};

export const getSlots = async (
	tid: number,
	roster: { pos: string; salary: number }[],
): Promise<RosterSlot[]> => {
	const rows = await leagueRows();
	const byPos = Map.groupBy(rows, (row) => row.pos);
	return Object.entries(POSITION_COUNTS).map(([pos, target]) => {
		const own = roster.filter((p) => p.pos === pos);
		const league = byPos.get(pos) ?? [];
		return {
			pos,
			name: getPositionConfig(pos)?.name ?? pos,
			side: SIDE[pos] ?? "special",
			count: own.length,
			target,
			starters: startersAt(pos),
			spending: own.reduce((sum, p) => sum + p.salary, 0),
			leagueSpending: otherTeamsSpending(league, tid),
			starterOvr: starterOvr(league, pos),
			ownStarterOvr: teamStarterOvr(league, pos, tid),
		};
	});
};

// The league's average starter at every position, the yardstick for a player's role
export const getStarterOvrs = async (): Promise<
	Record<string, number | undefined>
> => {
	const byPos = Map.groupBy(await leagueRows(), (row) => row.pos);
	return Object.fromEntries(
		Object.keys(POSITION_COUNTS).map((pos) => [
			pos,
			starterOvr(byPos.get(pos) ?? [], pos),
		]),
	);
};

export const salaryCapInfo = (payroll: number) => ({
	payroll,
	salaryCap: g.get("salaryCap"),
	minPayroll: g.get("minPayroll"),
	luxuryPayroll: g.get("luxuryPayroll"),
	hardCap: g.get("salaryCapType") === "hard",
});
