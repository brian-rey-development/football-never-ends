import { clamp01 } from "@fne/kernel";
import type {
	ExecutiveTraits,
	OwnerObjective,
	OwnerPlan,
	OwnerTraits,
} from "../../../../common/executiveTypes.ts";
import type { OwnerMood } from "../../../../common/types/messages.ts";
import {
	capMoodDelta,
	carryMood,
	FOOTBALL_MOOD_CAP,
	MOOD_RETAIN,
	playoffsDelta,
	seasonMoodDelta,
	winsDelta,
} from "./moodDeltas.ts";
import { fireThreshold, shieldedBySeason } from "./patience.ts";
import { NEUTRAL_OWNER_TRAITS } from "../kernel/ownerSpec.ts";
import { sdsFrom } from "./traitScale.ts";

// One finished regular season of a GM's current job, oldest first
export type ReviewSeason = {
	won: number;
	lost: number;
	tied: number;
	playoffRoundsWon: number;
	numPlayoffRounds: number;
	// What the owner asked of the team, marked met or missed after the playoffs. Missing for a season played before owners set goals and in a league where they set none, which is then judged by the old math.
	objectives?: readonly OwnerObjective[];
	// The plan the owner and the GM had agreed for the season
	plan?: OwnerPlan;
};

export type ExitReason = "fired" | "retired";

export type GmReview = {
	eid: number;
	age: number;
	seasons: readonly ReviewSeason[];
	fireRoll: number;
	retireRoll: number;
	// The owner who judges the GM, neutral when owners do not act on their traits
	owner: OwnerTraits;
};

// A new GM gets two seasons before a losing record alone can cost him the job, one under a quick owner and three under a patient one
export const GRACE_SEASONS = 2;
const MIN_GRACE_SEASONS = 1;
const MAX_GRACE_SEASONS = 3;
// A season of grace is a big step, so an owner one standard deviation from the norm in patience moves it by a little over half a season, which rounds to the next whole one
const GRACE_PER_SD = 0.6;
// Half of one missed postseason (0.2), so a patient owner lets the mood sink that much further before he acts
const PATIENCE_SLOPE = 0.1;
// Three points of winning percentage per standard deviation, half a win in a 17 game season, so an ambitious owner is not satisfied by .500
const AMBITION_SLOPE = 0.03;
// About two seasons of three wins each, which is what it takes to lose the job inside the grace period
export const EXTREME_SECURITY = -0.7;
// One missed postseason costs 0.2 of the owner's mood, so above this a GM can miss once more and still not be in the red
const FIRE_BELOW = 0.2;
// From there the chance grows to certain at a mood of zero
const FIRE_SPAN = 0.2;
// A losing run is read over three seasons, so one bad year is not a run
export const RUN_SEASONS = 3;
// A GM at .500 or better over the run keeps the job whatever the mood
const SAFE_RUN = 0.5;
// The run counts in full once it is this far under .500, about two and a half wins over three seasons
const RUN_SPAN = 0.05;
// The NFL changes four or five GMs in a normal year and seven in its busiest, and that count includes the ones who retire
export const MAX_CHANGES = 7;
// The chance to retire starts at 60 and grows five points a year, so nobody works past 80
const RETIRE_AFTER = 60;
const RETIRE_STEP = 0.05;
// A GM who is certain to go next year moves half the way from the center of the trait to its top
export const HOT_SEAT_WIN_NOW = 0.25;

// A GM is out of danger when his mood sits this far above the line where the owner fires. Moods above the line by more than about 1.5 are rare once a GM is past his grace period, and two seeded 20 season leagues with drawn owners and the football mood cap gave 4.5 and 4.35 firings and retirements a year with this width, against the NFL's four or five. A width of 1.25 gave 3.9, and the width needs measuring again when the mood constants move.
const FIRE_RAMP = 1.5;

const gamesOf = (s: ReviewSeason) => s.won + s.lost + s.tied;

// The owner's mood about wins and playoffs, added up over the job the way the user's owner adds it up
export const securityOf = (seasons: readonly ReviewSeason[]) => {
	let wins = 0;
	let playoffs = 0;
	for (const s of seasons) {
		wins += capMoodDelta(wins, winsDelta(s.won, gamesOf(s)));
		playoffs += capMoodDelta(
			playoffs,
			playoffsDelta(s.playoffRoundsWon, s.numPlayoffRounds),
		);
	}
	return wins + playoffs;
};

export const graceSeasonsOf = (owner: OwnerTraits) =>
	Math.min(
		MAX_GRACE_SEASONS,
		Math.max(
			MIN_GRACE_SEASONS,
			Math.round(GRACE_SEASONS + GRACE_PER_SD * sdsFrom(owner.patience)),
		),
	);

export const fireBelowOf = (owner: OwnerTraits) =>
	FIRE_BELOW - PATIENCE_SLOPE * sdsFrom(owner.patience);

export const safeRunOf = (owner: OwnerTraits) =>
	SAFE_RUN + AMBITION_SLOPE * sdsFrom(owner.ambition);

export const runWinPct = (seasons: readonly ReviewSeason[]) => {
	const run = seasons.slice(-RUN_SEASONS);
	const games = run.reduce((total, s) => total + gamesOf(s), 0);
	const wins = run.reduce((total, s) => total + s.won + s.tied / 2, 0);
	return games === 0 ? SAFE_RUN : wins / games;
};

const madePlayoffs = (s: ReviewSeason | undefined) =>
	s !== undefined && s.playoffRoundsWon >= 0;

// Inside the grace period only a collapse costs the job. After it the owner needs both a soured mood and a losing run, and never acts after a playoff season.
export const fireChance = (
	seasons: readonly ReviewSeason[],
	owner: OwnerTraits = NEUTRAL_OWNER_TRAITS,
) => {
	if (seasons.length === 0) {
		return 0;
	}
	const security = securityOf(seasons);
	if (seasons.length <= graceSeasonsOf(owner)) {
		return security <= EXTREME_SECURITY ? 1 : 0;
	}
	if (madePlayoffs(seasons.at(-1))) {
		return 0;
	}
	return (
		clamp01((fireBelowOf(owner) - security) / FIRE_SPAN) *
		clamp01((safeRunOf(owner) - runWinPct(seasons)) / RUN_SPAN)
	);
};

const NO_MOOD: OwnerMood = { wins: 0, playoffs: 0, money: 0 };

const totalOf = (mood: OwnerMood) => mood.wins + mood.playoffs + mood.money;

// AI teams run no budget the GM controls, so the money part of the mood stays at zero for them, whatever the goals about payroll and profit say
const seasonDelta = (s: ReviewSeason, owner: OwnerTraits): OwnerMood => ({
	...seasonMoodDelta({
		won: s.won,
		numGames: gamesOf(s),
		playoffRoundsWon: s.playoffRoundsWon,
		numPlayoffRounds: s.numPlayoffRounds,
		profit: 0,
		salaryCap: 0,
		budget: false,
		objectives: s.objectives ?? [],
		owner,
		plan: s.plan,
	}),
	money: 0,
});

// The mood the owner has of a GM, built the way the user's owner builds it. Each season is judged against what the owner asked for, and the mood forgets a share of what came before.
export const moodOf = (seasons: readonly ReviewSeason[], owner: OwnerTraits) =>
	totalOf(
		seasons.reduce(
			(mood, s) =>
				carryMood(mood, seasonDelta(s, owner), MOOD_RETAIN, FOOTBALL_MOOD_CAP)
					.mood,
			NO_MOOD,
		),
	);

// How far the mood sits above the line where this owner fires. The user's owner uses the same line, which a rebuild the owner agreed to lowers.
export const marginOf = (
	seasons: readonly ReviewSeason[],
	owner: OwnerTraits,
) => moodOf(seasons, owner) - fireThreshold(owner, seasons.at(-1)?.plan);

// A season played without goals has none to miss, so a playoff spot is all it takes there
const shielded = (season: ReviewSeason) =>
	season.objectives === undefined
		? season.playoffRoundsWon >= 0
		: shieldedBySeason({ ...season, ownerObjectives: season.objectives });

// The user's rule, for an AI GM. Nobody is fired after a season with a playoff spot and every goal met, and inside the grace period only a mood that has reached the line costs the job. Past it the chance grows from zero, FIRE_RAMP above the line, to certain at it.
export const gmFireChance = (
	seasons: readonly ReviewSeason[],
	owner: OwnerTraits = NEUTRAL_OWNER_TRAITS,
) => {
	const last = seasons.at(-1);
	if (last === undefined || shielded(last)) {
		return 0;
	}
	const margin = marginOf(seasons, owner);
	if (seasons.length <= graceSeasonsOf(owner)) {
		return margin <= 0 ? 1 : 0;
	}
	return clamp01(1 - margin / FIRE_RAMP);
};

export const retireChance = (age: number) =>
	clamp01((age - RETIRE_AFTER) * RETIRE_STEP);

export type ReviewOutcome = {
	exits: Map<number, ExitReason>;
	// The chance each GM who stays had of being fired, which is how hot the seat is
	pressure: Map<number, number>;
};

type Judged = GmReview & { chance: number; margin: number };

const worstFirst = (a: Judged, b: Judged) =>
	a.margin - b.margin || a.eid - b.eid;

const judge = (review: GmReview): Judged => ({
	...review,
	chance: gmFireChance(review.seasons, review.owner),
	margin: marginOf(review.seasons, review.owner),
});

const firedOf = (judged: readonly Judged[]) =>
	judged
		.filter((review) => review.fireRoll < review.chance)
		.toSorted(worstFirst)
		.slice(0, MAX_CHANGES)
		.map((review) => review.eid);

// The oldest go first when more want to retire than the offseason has room for, and the rest stay one more year
const retiredOf = (staying: readonly Judged[], room: number) =>
	staying
		.filter((review) => review.retireRoll < retireChance(review.age))
		.toSorted((a, b) => b.age - a.age || a.eid - b.eid)
		.slice(0, Math.max(0, room))
		.map((review) => review.eid);

export const decideExits = (reviews: readonly GmReview[]): ReviewOutcome => {
	const judged = reviews.map(judge);
	const fired = new Set(firedOf(judged));
	const staying = judged.filter((review) => !fired.has(review.eid));
	const retired = new Set(retiredOf(staying, MAX_CHANGES - fired.size));
	const exits = new Map<number, ExitReason>([
		...[...fired].map((eid) => [eid, "fired"] as const),
		...[...retired].map((eid) => [eid, "retired"] as const),
	]);
	const pressure = new Map(
		staying
			.filter((review) => !retired.has(review.eid))
			.map((review) => [review.eid, review.chance]),
	);
	return { exits, pressure };
};

// A GM who may lose the job plays for this season. The strategy code reads this through the knobs, as a lower strategyThreshold and a higher strategyWeight.
export const withUrgency = (
	traits: ExecutiveTraits,
	pressure: number | undefined,
): ExecutiveTraits =>
	pressure === undefined || pressure <= 0
		? traits
		: {
				...traits,
				winNow: Math.min(1, traits.winNow + HOT_SEAT_WIN_NOW * pressure),
			};
