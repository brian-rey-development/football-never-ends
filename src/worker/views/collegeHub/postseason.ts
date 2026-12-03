import type {
	CollegePostGame,
	CollegePostseason,
	CollegeSeason,
} from "@fne/college";
import { SEASON_WEEKS, FIRST_ROUND_WEEK, TITLE_WEEK } from "@fne/college";
import {
	lookup,
	programOf,
	ranksBefore,
	rankedOf,
	sentenceLabel,
	type ByCtid,
	type Teams,
} from "./shared.ts";
import type {
	BracketData,
	BracketRound,
	BracketSide,
	BracketSlot,
	PostGameRow,
	PostseasonBody,
	SeedRow,
} from "./types.ts";

const QUARTERS = FIRST_ROUND_WEEK + 1;
const SEMIS = SEASON_WEEKS - 1;
const ROUND_LABELS: Record<number, string> = {
	[FIRST_ROUND_WEEK]: "First round",
	[QUARTERS]: "Quarterfinals",
	[SEMIS]: "Semifinals",
	[SEASON_WEEKS]: "National championship",
};
const FULL_FIELD = 12;
const SEMI_FIELD = 4;
const FINAL_FIELD = 2;

type Node =
	| { kind: "bye"; seed: number }
	| { kind: "pair"; week: number; seeds: [number, number] }
	| { kind: "game"; week: number; from: [Node, Node] };

type Resolved = { slot: BracketSlot; winner?: number };
type Context = { byCtid: ByCtid; field: number[]; games: CollegePostGame[] };

const bye = (seed: number): Node => ({ kind: "bye", seed });
const pair = (week: number, a: number, b: number): Node => ({
	kind: "pair",
	week,
	seeds: [a, b],
});
const game = (week: number, from: [Node, Node]): Node => ({
	kind: "game",
	week,
	from,
});

// Each quarterfinal is a resting seed and the winner of the first round game beside it, listed so that neighbours meet in the semifinals. Seeds are places in the field, from zero.
const QUARTER_PLAN: { rest: number; opener: [number, number] }[] = [
	{ rest: 0, opener: [7, 8] },
	{ rest: 3, opener: [4, 11] },
	{ rest: 1, opener: [6, 9] },
	{ rest: 2, opener: [5, 10] },
];

const fullField = (): Node[][] => {
	const quarters = QUARTER_PLAN.map(({ rest, opener }) =>
		game(QUARTERS, [bye(rest), pair(FIRST_ROUND_WEEK, ...opener)]),
	);
	const semis = [
		game(SEMIS, [quarters[0]!, quarters[1]!]),
		game(SEMIS, [quarters[2]!, quarters[3]!]),
	];
	const openers = quarters.flatMap((node) =>
		node.kind === "game" ? node.from : [],
	);
	return [
		openers,
		quarters,
		semis,
		[game(SEASON_WEEKS, [semis[0]!, semis[1]!])],
	];
};

const semiField = (): Node[][] => {
	const semis = [pair(SEMIS, 3, 0), pair(SEMIS, 2, 1)];
	return [semis, [game(SEASON_WEEKS, [semis[0]!, semis[1]!])]];
};

const levelsOf = (size: number): Node[][] => {
	if (size === FULL_FIELD) {
		return fullField();
	}
	if (size === SEMI_FIELD) {
		return semiField();
	}
	return size === FINAL_FIELD ? [[pair(SEASON_WEEKS, 0, 1)]] : [];
};

const winnerOf = (played: CollegePostGame | undefined) => {
	if (!played?.score) {
		return undefined;
	}
	return played.score[0] > played.score[1] ? played.home : played.away;
};

const sideOf = (
	ctx: Context,
	ctid: number,
	played: CollegePostGame | undefined,
): BracketSide => {
	const score = played?.score;
	const seed = ctx.field.indexOf(ctid) + 1;
	const program = programOf(ctx.byCtid, ctid);
	if (!played || !score) {
		return { ...program, seed };
	}
	const outcome = winnerOf(played) === ctid ? "won" : "lost";
	return {
		...program,
		seed,
		pts: score[played.home === ctid ? 0 : 1],
		outcome,
	};
};

const meeting = (ctx: Context, week: number, a: number, b: number) =>
	ctx.games.find(
		(g) =>
			g.week === week &&
			[g.home, g.away].includes(a) &&
			[g.home, g.away].includes(b),
	);

const slotOf = (ctx: Context, week: number, ctids: number[]): Resolved => {
	const [a, b] = ctids.toSorted(
		(x, y) => ctx.field.indexOf(x) - ctx.field.indexOf(y),
	);
	const played =
		a !== undefined && b !== undefined ? meeting(ctx, week, a, b) : undefined;
	const sides = [a, b].map((ctid) =>
		ctid === undefined ? undefined : sideOf(ctx, ctid, played),
	);
	return {
		slot: { teams: [sides[0], sides[1]], bye: false },
		winner: winnerOf(played),
	};
};

const resolve = (ctx: Context, node: Node): Resolved => {
	if (node.kind === "bye") {
		const ctid = ctx.field[node.seed]!;
		return {
			slot: { teams: [sideOf(ctx, ctid, undefined), undefined], bye: true },
			winner: ctid,
		};
	}
	if (node.kind === "pair") {
		return slotOf(
			ctx,
			node.week,
			node.seeds.map((seed) => ctx.field[seed]!),
		);
	}
	const winners = node.from.map((child) => resolve(ctx, child).winner);
	return slotOf(
		ctx,
		node.week,
		winners.filter((ctid) => ctid !== undefined),
	);
};

const weekOf = (node: Node) =>
	node.kind === "bye" ? FIRST_ROUND_WEEK : node.week;

const roundOf = (ctx: Context, nodes: Node[], index: number): BracketRound => {
	const week = weekOf(nodes[0]!);
	return {
		key: String(index),
		label: ROUND_LABELS[week] ?? `Week ${week}`,
		slots: nodes.map((node) => resolve(ctx, node).slot),
	};
};

const bracketOf = (
	byCtid: ByCtid,
	postseason: CollegePostseason,
): BracketData | undefined => {
	const field = postseason.playoff.seeds;
	const levels = levelsOf(field.length);
	if (levels.length === 0) {
		return undefined;
	}
	const ctx: Context = {
		byCtid,
		field,
		games: postseason.playoff.rounds.flat(),
	};
	const decider = resolve(ctx, levels.at(-1)![0]!);
	const champion = decider.winner;
	return {
		rounds: levels.map((nodes, i) => roundOf(ctx, nodes, i)),
		...(champion === undefined
			? {}
			: { champion: sideOf(ctx, champion, undefined) }),
	};
};

const postRow = (
	byCtid: ByCtid,
	doc: CollegeSeason,
	played: CollegePostGame,
): PostGameRow => {
	const ranks = ranksBefore(doc, played.week);
	const side = (ctid: number, pts: number | undefined) => ({
		...rankedOf(byCtid, ranks, ctid),
		...(pts === undefined ? {} : { pts }),
	});
	return {
		week: played.week,
		label: sentenceLabel(played.label),
		away: side(played.away, played.score?.[1]),
		home: side(played.home, played.score?.[0]),
	};
};

const fieldOf = (byCtid: ByCtid, postseason: CollegePostseason | undefined) =>
	(postseason?.playoff.seeds ?? []).map((ctid, i): SeedRow => ({
		seed: i + 1,
		...programOf(byCtid, ctid),
	}));

export const shapePostseason = (
	teams: Teams,
	doc: CollegeSeason,
): PostseasonBody => {
	const byCtid = lookup(teams);
	const { postseason } = doc;
	const started = (doc.revealedWeek ?? 0) >= TITLE_WEEK;
	if (!postseason || !started) {
		return {
			tab: "postseason",
			started: false,
			field: [],
			bracket: undefined,
			titleGames: [],
			bowls: [],
		};
	}
	return {
		tab: "postseason",
		started: true,
		field: fieldOf(byCtid, postseason),
		bracket: bracketOf(byCtid, postseason),
		titleGames: postseason.titleGames.map((g) => postRow(byCtid, doc, g)),
		bowls: postseason.bowls.map((g) => postRow(byCtid, doc, g)),
	};
};
