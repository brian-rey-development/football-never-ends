import {
	formatProfileValue,
	type ProfileGame,
	type ProfileGames,
	derive,
	toAxis,
	type MetricContext,
	type StatTotals,
	type Column,
	type PositionConfig,
} from "@fne/football";
import type { Game } from "../../../common/types/game.ts";
import { boxScoreStat } from "../../../common/boxScoreStat.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
const abbrevOf = (tid: number) => g.get("teamInfoCache")[tid]?.abbrev ?? "???";

const resultOf = (game: Game, side: 0 | 1) => {
	const us = game.teams[side].pts;
	const them = game.teams[side === 0 ? 1 : 0].pts;
	const letter = us > them ? "W" : us < them ? "L" : "T";
	return `${letter} ${us}-${them}`;
};

export const formatCell = (t: StatTotals, column: Column) =>
	formatProfileValue(t[column.key] ?? 0, column.format ?? "int");

const toRow = (
	game: Game,
	pid: number,
	week: number,
	config: PositionConfig,
	context: MetricContext,
): ProfileGame | undefined => {
	const side = game.teams[0].players.some((p) => p.pid === pid) ? 0 : 1;
	const row = game.teams[side].players.find((p) => p.pid === pid);
	if (!row) {
		return undefined;
	}
	const totals = derive({ ...(row as Record<string, number>), gp: 1 });
	return {
		gid: game.gid,
		week,
		tid: game.teams[side].tid,
		oppTid: game.teams[side === 0 ? 1 : 0].tid,
		opp: abbrevOf(game.teams[side === 0 ? 1 : 0].tid),
		home: side === 0,
		result: resultOf(game, side),
		cells: config.log.map((column) => formatCell(totals, column)),
		value: config.game.value(totals, context),
	};
};

const playedIn = (pid: number) => (game: Game) =>
	game.teams.some((t) =>
		t.players.some((p) => p.pid === pid && (boxScoreStat(p, "gp") ?? 0) > 0),
	);

export const getGames = async (
	pid: number,
	season: number,
	config: PositionConfig,
	context: MetricContext,
	reference: number,
): Promise<ProfileGames | undefined> => {
	const games = await idb.merged.games.getAll(
		{ season },
		{ filter: playedIn(pid) },
	);
	const regular = games
		.filter((game) => game.playoffs === false || game.playoffs === undefined)
		.toSorted((a, b) => a.gid - b.gid);
	const rows = regular.flatMap(
		(game, i) => toRow(game, pid, i + 1, config, context) ?? [],
	);
	if (rows.length === 0) {
		return undefined;
	}
	return {
		season,
		metric: toAxis(config.game),
		reference,
		columns: config.log.map((c) => c.label),
		rows,
	};
};
