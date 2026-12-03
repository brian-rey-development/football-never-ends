import type { PlayoffSeriesTeamAugmented } from "../../../common/types/playoffs.ts";
import type { View } from "@fne/contract";
import { helpers } from "../../util/helpers.ts";

export type PlayoffsView = Extract<View<"playoffs">, { series: unknown }>;
export type SeriesTeam = PlayoffSeriesTeamAugmented;
export type Series = PlayoffsView["series"][number][number];

export type Outcome = "won" | "lost" | undefined;

const capitalize = (text: string) =>
	text.charAt(0).toUpperCase() + text.slice(1);

export const roundName = (view: PlayoffsView, round: number) =>
	capitalize(
		helpers.playoffRoundName(round, view.series.length, view.playoffsByConf),
	);

// A series with no away team is a bye: the home team advances without playing, so neither side is marked as a winner
export const outcomes = (
	series: Pick<Series, "home" | "away">,
	toWin: number,
): [Outcome, Outcome] => {
	if (!series.away) {
		return [undefined, undefined];
	}
	if (series.home.won >= toWin) {
		return ["won", "lost"];
	}
	if (series.away.won >= toWin) {
		return ["lost", "won"];
	}
	return [undefined, undefined];
};

export const slotCount = (view: PlayoffsView, round: number) =>
	Math.max(1, (view.series[0]?.length ?? 0) / 2 ** round);

export const championOf = (view: PlayoffsView) => {
	const last = view.series.length - 1;
	const finals = view.series[last]?.[0];
	const toWin = view.numGamesToWinSeries[last] ?? 1;
	if (!finals) {
		return undefined;
	}
	const [home, away] = outcomes(finals, toWin);
	return home === "won"
		? finals.home
		: away === "won"
			? finals.away
			: undefined;
};

const teamsOf = (series: Pick<Series, "home" | "away">) =>
	[series.home, series.away].filter(
		(t): t is SeriesTeam => t !== undefined && !t.pendingPlayIn,
	);

const lastRoundOf = (view: PlayoffsView, tid: number) =>
	view.series.findLastIndex((round) =>
		round.some((s) => teamsOf(s).some((t) => t.tid === tid)),
	);

export type UserStatus = { value: string; note?: string };

// Where the user's team stands, in the words a fan would use: still alive, knocked out in a named round, or not in the field
export const userStatus = (
	view: PlayoffsView,
	tid: number,
): UserStatus | undefined => {
	const round = lastRoundOf(view, tid);
	if (round < 0) {
		const inPlayIn = view.playIns?.some((p) =>
			p.some((s) => teamsOf(s).some((t) => t.tid === tid)),
		);
		return inPlayIn ? { value: "In the play-in" } : undefined;
	}
	const series = view.series[round]!.find((s) =>
		teamsOf(s).some((t) => t.tid === tid),
	)!;
	const mine = series.home.tid === tid ? series.home : series.away!;
	const [home, away] = outcomes(series, view.numGamesToWinSeries[round] ?? 1);
	const result = series.home.tid === tid ? home : away;
	const note = `Seed ${mine.seed}`;
	if (result === "lost") {
		return {
			value: `Out in the ${roundName(view, round).toLowerCase()}`,
			note,
		};
	}
	if (result === "won" && round === view.series.length - 1) {
		return { value: "Champions", note };
	}
	return {
		value: "Alive",
		note: `${note}, ${roundName(view, round).toLowerCase()}`,
	};
};

export const fieldSize = (view: PlayoffsView) => {
	const first = view.series[0] ?? [];
	const teams = first.flatMap(teamsOf).length;
	const pending = first.filter((s) => s.away?.pendingPlayIn).length;
	const byes = first.filter((s) => !s.away).length;
	return { teams: teams + pending, byes };
};

export const formatNote = (view: PlayoffsView) => {
	const games = view.numGamesPlayoffSeries;
	const single = games.every((n) => n === 1);
	const { byes } = fieldSize(view);
	const parts = [
		byes > 0 ? `${byes} ${byes === 1 ? "bye" : "byes"}` : undefined,
		single ? "single games" : `best of ${games.join(", ")}`,
	];
	return parts.filter(Boolean).join(", ");
};

// The worker creates a round's series once the round before it ends, so the last round with series is the one being played
export const currentRound = (view: PlayoffsView) =>
	Math.max(
		0,
		view.series.findLastIndex((round) => round.length > 0),
	);
