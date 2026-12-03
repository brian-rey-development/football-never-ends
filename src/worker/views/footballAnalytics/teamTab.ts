import {
	type TeamHeader,
	type TeamTabData,
	stat,
	type MetricDef,
} from "@fne/football";
import type { Game } from "../../../common/types/game.ts";
import { drivesByTeam, driveOutcomeRows, pointsByStartRows } from "./drives.ts";
import type { SeasonData } from "./load.ts";
import {
	coverageBars,
	offenseBars,
	sackBars,
	teamPlayerTotals,
} from "./players.ts";
import { successByDownRows } from "./downs.ts";
import {
	CLASSIC_METRIC,
	CLASSIC_METRICS,
	rankedSide,
	TEAM_METRIC,
	unitRows,
} from "./teamMetrics.ts";
import {
	oneScoreRecord,
	recordText,
	sidesOf,
	teamGames,
	weekRows,
} from "./weeks.ts";

const oneScore = (tid: number, games: Game[]) =>
	oneScoreRecord(
		teamGames(tid, games).map((game) => {
			const { own, opp } = sidesOf(game, tid);
			return { own: own.pts, opp: opp.pts };
		}),
	);

export const teamHeader = (tid: number, data: SeasonData): TeamHeader => {
	const ts = data.seasons.find((row) => row.tid === tid);
	const totals = data.totals.find((row) => row.tid === tid)?.totals ?? {};
	const both = (def: MetricDef) => ({
		offense: rankedSide(def, tid, data.totals, "offense"),
		defense: rankedSide(def, tid, data.totals, "defense"),
	});
	return {
		record: recordText(ts?.won ?? 0, ts?.lost ?? 0, ts?.tied ?? 0),
		oneScore: oneScore(tid, data.games),
		pointDiff: stat(totals, "pts") - stat(totals, "oppPts"),
		efficiency: data.totals.some((row) => (row.totals.advGp ?? 0) > 0)
			? { kind: "epa", ...both(TEAM_METRIC.epaPlay) }
			: { kind: "yards", ...both(CLASSIC_METRIC.ydsPerPlay) },
		pointsPerDrive: both(TEAM_METRIC.pointsPerDrive),
	};
};

export const teamTab = (
	tid: number,
	season: number,
	data: SeasonData,
	tracked: boolean,
): TeamTabData => {
	const drives = drivesByTeam(data.games.filter((game) => !game.playoffs));
	const roster = teamPlayerTotals(data.players, tid, season);
	const abbrev = (other: number) =>
		data.teams.find((team) => team.tid === other)?.abbrev ?? "";
	return {
		units: tracked
			? unitRows(tid, data.totals)
			: unitRows(tid, data.totals, CLASSIC_METRICS),
		weeks: weekRows(tid, data.games, abbrev, tracked),
		driveOutcomes: driveOutcomeRows(tid, drives),
		pointsByStart: pointsByStartRows(tid, drives),
		successByDown: successByDownRows(tid, data.totals),
		offenseByPlayer: offenseBars(roster, season),
		coverageByPlayer: coverageBars(roster, season),
		sacksByPlayer: sackBars(roster, season),
	};
};
