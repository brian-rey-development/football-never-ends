import { RATINGS, type RatingKey } from "@fne/football";
import type { CollegePlayer } from "../types.ts";
import type { PlayerRatings } from "@fne/football";
import { last } from "@fne/kernel";
import { PLAN_POSITIONS, type PlanPosition } from "./positionPlan.ts";

// What the engine is shown in place of a player's ratings. The rows keep their true ratings, and only position overalls and composites for a game are computed from the view.
export type EngineView = { level: number; spread: number; knee: number };

export type RatingMeans = Record<RatingKey, number>;

const MAX_RATING = 100;

export const IDENTITY_VIEW: EngineView = {
	level: 0,
	spread: 1,
	knee: MAX_RATING,
};

// The engine's talent anchors expect pro rosters, and a college roster at its true level scores less than half of what real college teams do. The spread between players comes from the recruits themselves since the Draft plan widened it, so the view only lifts them.
export const COLLEGE_VIEW: EngineView = {
	level: 31,
	spread: 1,
	knee: 85,
};

// Above the knee a rating approaches 100 without reaching it, so a wider spread still separates the best players
const compress = (value: number, knee: number) => {
	const room = MAX_RATING - knee;
	if (value <= knee || room <= 0) {
		return Math.min(value, MAX_RATING);
	}
	return knee + room * (1 - Math.exp(-(value - knee) / room));
};

const viewOne = (value: number, mean: number, view: EngineView) =>
	Math.max(
		0,
		compress(mean + view.spread * (value - mean) + view.level, view.knee),
	);

export const viewRatings = (
	ratings: PlayerRatings,
	view: EngineView,
	means: RatingMeans,
): PlayerRatings => {
	if (view === IDENTITY_VIEW) {
		return { ...ratings };
	}
	const raw = ratings as PlayerRatings & RatingMeans;
	const seen = RATINGS.map((key) => [key, viewOne(raw[key], means[key], view)]);
	return { ...ratings, ...Object.fromEntries(seen) };
};

const meansOf = (rows: RatingMeans[]) =>
	Object.fromEntries(
		RATINGS.map((key) => [
			key,
			rows.reduce((sum, row) => sum + row[key], 0) / Math.max(rows.length, 1),
		]),
	) as RatingMeans;

export const positionMeans = (
	players: CollegePlayer[],
): Record<PlanPosition, RatingMeans> => {
	const rows = players.map(
		(p) => last(p.ratings) as PlayerRatings & RatingMeans,
	);
	const at = (pos: PlanPosition) => rows.filter((row) => row.pos === pos);
	return Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [pos, meansOf(at(pos))]),
	) as Record<PlanPosition, RatingMeans>;
};
