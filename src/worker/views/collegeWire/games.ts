import type { CollegePostGame, CollegeSeason } from "@fne/college";
import type { FactGame } from "../../core/college/index.ts";
import { BOWL_LABEL, SEASON_WEEKS } from "@fne/college";
import {
	rankedOf,
	ranksBefore,
	sentenceLabel,
	type ByCtid,
	type Ranks,
} from "../collegeHub/shared.ts";
import type { RecordOf } from "./records.ts";
import type {
	RawStory,
	PostseasonStage,
	WireGame,
} from "../../../common/collegeWireTypes.ts";

// A ranked loser counts as upset by an unranked winner, or by one ranked at least this many places lower
const UPSET_GAP = 8;
// Two programs this high meeting is a game of the week whatever the result
const SHOWDOWN_RANK = 10;
const RANKS = 25;

const WEIGHT = {
	upset: 50,
	showdown: 45,
	conference: 55,
	bowl: 35,
	bowls: 15,
	playoff: 70,
	final: 100,
};

type Ctx = { doc: CollegeSeason; byCtid: ByCtid; recordOf: RecordOf };

type Score = Pick<FactGame, "week" | "home" | "away" | "homePts" | "awayPts">;

const resultOf = (ctx: Ctx, ranks: Ranks, game: Score): WireGame => {
	const side = (ctid: number, pts: number) => {
		const { rank, ...program } = rankedOf(ctx.byCtid, ranks, ctid);
		const record = ctx.recordOf(ctid, game.week);
		const ranked = rank !== undefined && rank <= RANKS ? { rank } : {};
		return { ...program, ...ranked, pts, record };
	};
	const home = side(game.home, game.homePts);
	const away = side(game.away, game.awayPts);
	return home.pts >= away.pts
		? { winner: home, loser: away }
		: { winner: away, loser: home };
};

// How far the winner sat below the loser, with an unranked winner one place past the poll
const rankGap = ({ winner, loser }: WireGame) =>
	(winner.rank ?? RANKS + 1) - (loser.rank ?? RANKS + 1);

const regularKind = (result: WireGame) => {
	if (result.loser.rank !== undefined && rankGap(result) >= UPSET_GAP) {
		return "upset";
	}
	const both = [result.winner.rank, result.loser.rank];
	return both.every((rank) => rank !== undefined && rank <= SHOWDOWN_RANK)
		? "showdown"
		: undefined;
};

const regularStory = (ctx: Ctx, game: FactGame): RawStory | undefined => {
	const result = resultOf(ctx, ranksBefore(ctx.doc, game.week), game);
	const kind = regularKind(result);
	if (kind === undefined) {
		return undefined;
	}
	const lift = kind === "upset" ? rankGap(result) : -(result.loser.rank ?? 0);
	return {
		kind,
		...result,
		key: `${kind}:${game.week}:${game.home}`,
		season: ctx.doc.season,
		week: game.week,
		weight: WEIGHT[kind] + lift,
	};
};

export const regularStories = (ctx: Ctx, games: readonly FactGame[]) =>
	games
		.filter((game) => game.label === undefined)
		.flatMap((game) => regularStory(ctx, game) ?? []);

const meta = (ctx: Ctx, key: string, week: number, weight: number) => ({
	key,
	season: ctx.doc.season,
	week,
	weight,
});

const postStory = (
	ctx: Ctx,
	game: CollegePostGame,
	stage: PostseasonStage,
): RawStory[] => {
	if (!game.score) {
		return [];
	}
	const [homePts, awayPts] = game.score;
	const ranks = ranksBefore(ctx.doc, game.week);
	const result = resultOf(ctx, ranks, { ...game, homePts, awayPts });
	const label = game.label === BOWL_LABEL ? "" : sentenceLabel(game.label);
	const key = `post:${game.week}:${game.home}`;
	const info = meta(ctx, key, game.week, WEIGHT[stage]);
	return [{ kind: "postseason", stage, label, ...result, ...info }];
};

type PostStory = Extract<RawStory, { kind: "postseason" }>;

const isPost = (story: RawStory): story is PostStory =>
	story.kind === "postseason";

const isRanked = (story: PostStory) =>
	story.winner.rank !== undefined || story.loser.rank !== undefined;

const roundup = (ctx: Ctx, rest: PostStory[]): RawStory[] => {
	const week = rest[0]?.week;
	if (week === undefined) {
		return [];
	}
	const games = rest.map(({ winner, loser }) => ({ winner, loser }));
	return [
		{ kind: "bowls", games, ...meta(ctx, `bowls:${week}`, week, WEIGHT.bowls) },
	];
};

// A bowl with a ranked team is its own story, and the rest of bowl season is one roundup
const bowlStories = (ctx: Ctx, bowls: readonly CollegePostGame[]) => {
	const stories = bowls
		.flatMap((game) => postStory(ctx, game, "bowl"))
		.filter(isPost);
	const rest = stories.filter((story) => !isRanked(story));
	return [...stories.filter(isRanked), ...roundup(ctx, rest)];
};

export const postseasonStories = (ctx: Ctx) => {
	const post = ctx.doc.postseason;
	if (!post) {
		return [];
	}
	return [
		...post.titleGames.flatMap((game) => postStory(ctx, game, "conference")),
		...bowlStories(ctx, post.bowls),
		...post.playoff.rounds
			.flat()
			.flatMap((game) =>
				postStory(ctx, game, game.week === SEASON_WEEKS ? "final" : "playoff"),
			),
	];
};
