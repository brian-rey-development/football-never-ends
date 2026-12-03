import { copy, fill } from "../../copy.ts";
import type { ReactNode } from "react";
import type {
	BracketRound,
	BracketSeries,
	BracketTeam,
	MarkTeam,
} from "@fne/ui";
import { helpers } from "../../util/helpers.ts";
import {
	outcomes,
	roundName,
	slotCount,
	type Outcome,
	type PlayoffsView,
	type Series,
	type SeriesTeam,
} from "./model.ts";

type TeamEditor = (team: SeriesTeam) => Partial<BracketTeam> | undefined;

export type BracketContext = {
	view: PlayoffsView;
	userTid: number;
	edit?: TeamEditor;
};

// A single series card only needs the season and whose team it is, so a page outside the bracket can draw one
export type SeriesContext = Pick<BracketContext, "userTid" | "edit"> & {
	view: Pick<PlayoffsView, "season">;
};

type Matchup = Pick<Series, "home" | "away" | "gids">;

export const markOf = (team: SeriesTeam): MarkTeam => ({
	abbrev: team.abbrev,
	imgURL: team.imgURL,
	imgURLSmall: team.imgURLSmall,
	color: team.colors[0],
});

export const rosterHref = (team: SeriesTeam, season: number) =>
	helpers.leagueUrl(["roster", `${team.abbrev}_${team.tid}`, season]);

const points = (team: SeriesTeam) =>
	team.sPts === undefined ? team.pts : `${team.pts} (${team.sPts})`;

// Series longer than one game show games won; a single game shows its score once it has been played
const scoreText = (team: SeriesTeam, toWin: number): ReactNode =>
	toWin > 1 ? team.won : team.pts === undefined ? undefined : points(team);

const scoreOf = (
	team: SeriesTeam,
	matchup: Matchup,
	toWin: number,
	season: number,
) => {
	const text = scoreText(team, toWin);
	const gid = matchup.gids?.at(-1);
	if (text === undefined || gid === undefined || !matchup.away) {
		return matchup.away ? text : undefined;
	}
	const href = helpers.leagueUrl([
		"game_log",
		`${team.abbrev}_${team.tid}`,
		season,
		gid,
	]);
	return <a href={href}>{text}</a>;
};

const teamOf = (
	team: SeriesTeam,
	outcome: Outcome,
	score: ReactNode,
	ctx: SeriesContext,
): BracketTeam => {
	if (team.pendingPlayIn) {
		return {
			key: `play-in-${team.cid}-${team.seed}`,
			seed: team.seed,
			name: copy.playoffs.playInWinner,
		};
	}
	const record = helpers.formatRecord(team.regularSeason);
	return {
		key: team.tid,
		seed: team.seed,
		team: markOf(team),
		name: team.region,
		short: team.abbrev,
		title: fill(copy.playoffs.teamTitle, { region: team.region, record }),
		href: rosterHref(team, ctx.view.season),
		score,
		outcome,
		subject: team.tid === ctx.userTid,
		...ctx.edit?.(team),
	};
};

export const seriesOf = (
	matchup: Matchup,
	key: string,
	toWin: number,
	ctx: SeriesContext,
): BracketSeries => {
	const [home, away] = outcomes(matchup, toWin);
	const score = (team: SeriesTeam) =>
		scoreOf(team, matchup, toWin, ctx.view.season);
	return {
		key,
		teams: [
			teamOf(matchup.home, home, score(matchup.home), ctx),
			matchup.away
				? teamOf(matchup.away, away, score(matchup.away), ctx)
				: undefined,
		],
		missing: copy.playoffs.bye,
	};
};

const pending = (key: string): BracketSeries => ({
	key,
	teams: [undefined, undefined],
});

const sameFormat = (view: PlayoffsView) =>
	view.numGamesPlayoffSeries.every((n) => n === view.numGamesPlayoffSeries[0]);

export const bracketRounds = (ctx: BracketContext): BracketRound[] =>
	ctx.view.series.map((round, r) => {
		const games = ctx.view.numGamesPlayoffSeries[r] ?? 1;
		const toWin = ctx.view.numGamesToWinSeries[r] ?? 1;
		return {
			key: String(r),
			label: roundName(ctx.view, r),
			note:
				sameFormat(ctx.view) || games === 1
					? undefined
					: fill(copy.playoffs.bestOf, { games }),
			series: Array.from({ length: slotCount(ctx.view, r) }, (_, i) => {
				const matchup = round[i];
				const key = `${r}-${i}`;
				return matchup ? seriesOf(matchup, key, toWin, ctx) : pending(key);
			}),
		};
	});

type PlayIn = NonNullable<PlayoffsView["playIns"]>[number];

// The two opening games feed the game for the last spot: the loser of the first meets the winner of the second
export const playInRounds = (
	playIn: PlayIn,
	index: number,
	ctx: BracketContext,
): BracketRound[] => {
	const [first, second, last] = playIn;
	const key = (n: number) => `play-in-${index}-${n}`;
	return [
		{
			key: "opening",
			label: copy.playoffs.playIn.opening,
			series: [
				seriesOf(first, key(0), 1, ctx),
				seriesOf(second, key(1), 1, ctx),
			],
		},
		{
			key: "last",
			label: copy.playoffs.playIn.last,
			series: [
				last
					? seriesOf(last, key(2), 1, { ...ctx, edit: undefined })
					: pending(key(2)),
			],
		},
	];
};

export const sideNames = (view: PlayoffsView): [string, string] | undefined => {
	const first = view.series[0] ?? [];
	if (view.playoffsByConf !== 2 || view.series.length < 2 || first.length < 2) {
		return undefined;
	}
	const half = Math.ceil(first.length / 2);
	const left = view.confNames[first[0]!.home.cid];
	const right = view.confNames[first[half]!.home.cid];
	return left && right ? [left, right] : undefined;
};
