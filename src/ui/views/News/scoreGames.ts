import type { BoardSide, RowGame } from "@fne/ui";
import { teamSlug } from "../../components/TeamSelect.tsx";
import { copy, fill } from "../../copy.ts";
import { helpers } from "../../util/helpers.ts";
import type { NewsView } from "./model.ts";

const S = copy.news.wire.scores;

// The game log shows the same strip for the rest of a finished game's week, so it takes only what it reads
export type ScoresView = Pick<NewsView, "results" | "teams" | "season">;

type Result = NewsView["results"][number];

const detail = ({ playoffs, overtimes }: Result) =>
	playoffs ? S.playoffs : overtimes > 0 ? S.finalOt : S.final;

const sideOf = (view: ScoresView, side: Result["won"]): BoardSide => {
	const team = view.teams[side.tid];
	return {
		abbrev: team?.abbrev ?? "",
		imgURL: team?.imgURL,
		imgURLSmall: team?.imgURLSmall,
		color: team?.colors[0],
		region: team?.abbrev ?? "",
		name: "",
		record: side.record,
		score: side.pts,
	};
};

const rowGame = (game: Result, view: ScoresView): RowGame => {
	const winner = sideOf(view, game.won);
	const loser = sideOf(view, game.lost);
	return {
		key: game.gid,
		href: helpers.leagueUrl([
			"game_log",
			teamSlug(game.won.tid),
			view.season,
			game.gid,
		]),
		label: fill(S.label, {
			winner: winner.region,
			winnerPts: game.won.pts,
			loser: loser.region,
			loserPts: game.lost.pts,
		}),
		status: "final",
		detail: detail(game),
		sides: [winner, loser],
	};
};

export const scoreGames = (view: ScoresView): RowGame[] =>
	view.results.map((game) => rowGame(game, view));
