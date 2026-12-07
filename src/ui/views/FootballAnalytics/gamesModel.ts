import { pct } from "@fne/kernel";
import type { FootballAnalytics, GameRow } from "@fne/football";
import { detailUrl } from "./format.ts";
import { copy, fill } from "../../copy.ts";

const TEXT = copy.footballAnalytics.games;

export const percent = (v: number | undefined) =>
	v === undefined ? "" : pct(v);

export const gameUrl = (data: FootballAnalytics, gid: number) =>
	detailUrl("games", data.team, data.season, gid);

const matchup = (row: GameRow) =>
	fill(TEXT.matchup, {
		where: row.home ? TEXT.home : TEXT.away,
		opponent: row.opponent.abbrev,
	});

export const gameLine = (row: GameRow) =>
	fill(TEXT.gameLine, {
		week: row.week,
		matchup: matchup(row),
		result: row.result,
		score: row.score,
	});
