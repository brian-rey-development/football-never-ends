import { randIntWith, type Rng, uniformWith } from "@fne/kernel";
import { type Depth, type RosterPlayer, setDepth } from "./depth.ts";

type LostRating = "spd" | "endu" | "thp";

export type SeasonInjury = {
	pid: number;
	type: string;
	// Weeks the player still misses
	gamesRemaining: number;
	// Points of athleticism a long injury costs for good, applied to the row when the season is closed
	ratingLoss?: Record<LostRating, number>;
};

const LOST_RATINGS: LostRating[] = ["spd", "endu", "thp"];
const MAX_LOSS = 20;
const SHORTEST = 0.25;
const LONGEST = 1.75;
// The pro rule for a lasting loss counts in games of an 82 game season, and a football game is worth three of them
const GAME_WEIGHT = 3;
const LASTING_FLOOR = 25;
const LASTING_SCALE = 82;

// One row of the injury list the pro rules draw from: how often it happens and how many games it costs
export type InjuryKind = { name: string; frequency: number; games: number };

const drawKind = (rng: Rng, kinds: readonly InjuryKind[]) => {
	const total = kinds.reduce((sum, injury) => sum + injury.frequency, 0);
	let draw = uniformWith(rng, 0, total);
	return (
		kinds.find((injury) => (draw -= injury.frequency) <= 0) ?? kinds.at(-1)!
	);
};

const drawLoss = (rng: Rng) =>
	Object.fromEntries(
		LOST_RATINGS.map((rating) => [rating, randIntWith(rng, 1, MAX_LOSS)]),
	) as Record<LostRating, number>;

const isLasting = (rng: Rng, games: number) => {
	const weighted = games * GAME_WEIGHT;
	return weighted > LASTING_FLOOR && rng() < weighted / LASTING_SCALE;
};

// The pro rule for type and length with no medical staff effect
export const drawInjury = (
	rng: Rng,
	pid: number,
	kinds: readonly InjuryKind[],
): SeasonInjury => {
	const kind = drawKind(rng, kinds);
	const gamesRemaining = Math.max(
		0,
		Math.round(uniformWith(rng, SHORTEST, LONGEST) * kind.games),
	);
	const injury = { pid, type: kind.name, gamesRemaining };
	return isLasting(rng, gamesRemaining)
		? { ...injury, ratingLoss: drawLoss(rng) }
		: injury;
};

export const advanceInjuries = (active: SeasonInjury[]): SeasonInjury[] =>
	active
		.map((injury) => ({
			...injury,
			gamesRemaining: injury.gamesRemaining - 1,
		}))
		.filter((injury) => injury.gamesRemaining > 0);

const SPECIALISTS = [
	["K", "P"],
	["P", "K"],
] as const;

// A punter can kick and a kicker can punt, so the one who is healthy does both before any other position is asked
const withSharedSpecialist = (healthy: RosterPlayer[]) =>
	SPECIALISTS.flatMap(([missing, other]) => {
		const cover = healthy.find((p) => p.pos === other);
		const needed = !healthy.some((p) => p.pos === missing);
		return needed && cover ? [{ ...cover, pos: missing }] : [];
	});

const NOBODY: ReadonlySet<number> = new Set();
// With fewer healthy players than this a program plays the ones it held out, as a freshman may play a few games and keep his redshirt
const MIN_PLAYING = 30;

// Who can play this week. A held player sits out unless too few of the others are healthy.
export const availableThisWeek = (
	roster: RosterPlayer[],
	active: SeasonInjury[],
	held: ReadonlySet<number> = NOBODY,
) => {
	const out = new Set(active.map((injury) => injury.pid));
	const healthy = roster.filter((p) => !out.has(p.pid));
	const playing = healthy.filter((p) => !held.has(p.pid));
	return playing.length < MIN_PLAYING ? healthy : playing;
};

export const weekDepth = (
	roster: RosterPlayer[],
	active: SeasonInjury[],
	held?: ReadonlySet<number>,
): Depth => {
	const playing = availableThisWeek(roster, active, held);
	return setDepth([...playing, ...withSharedSpecialist(playing)]);
};
