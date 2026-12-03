import { choice, shuffle } from "../../../common/random.ts";

type Matchup = [number, number];

const NUM_WEEKS = 18;
const MAX_ATTEMPTS = 100;

// Slot w of a team holds the index of its game in week w, if any
type WeekSlots = Map<number, (number | undefined)[]>;

const freeWeeks = (slots: (number | undefined)[]) =>
	slots.flatMap((game, week) => (game === undefined ? [week] : []));

const otherEnd = (matchup: Matchup, tid: number) =>
	matchup[0] === tid ? matchup[1] : matchup[0];

// The chain of games that alternate between week a and week b, starting from a game of team tid in week a
const alternatingPath = (
	matchups: Matchup[],
	slots: WeekSlots,
	start: number,
	a: number,
	b: number,
) => {
	const path: { game: number; week: number }[] = [];
	const visited = [start];
	let tid = start;
	let week = a;
	for (let game = slots.get(tid)![week]; game !== undefined;) {
		path.push({ game, week });
		tid = otherEnd(matchups[game]!, tid);
		visited.push(tid);
		week = week === a ? b : a;
		game = slots.get(tid)![week];
	}
	return { path, visited };
};

const setWeek = (
	matchups: Matchup[],
	slots: WeekSlots,
	game: number,
	week: number,
	value: number | undefined,
) => {
	for (const tid of matchups[game]!) {
		slots.get(tid)![week] = value;
	}
};

// Weeks a (free for team 0) and b (free for team 1) whose alternating chain from team 1 never reaches team 0, so swapping them along the chain frees week a for both
const findSwap = (
	matchups: Matchup[],
	slots: WeekSlots,
	[tid0, tid1]: Matchup,
	free0: number[],
	free1: number[],
) => {
	for (const a of free0) {
		for (const b of free1) {
			const { path, visited } = alternatingPath(matchups, slots, tid1, a, b);
			if (!visited.includes(tid0)) {
				return { a, b, path };
			}
		}
	}
	return undefined;
};

type Swap = NonNullable<ReturnType<typeof findSwap>>;

// Moves every game on the chain to the other of the two weeks, which frees week a for both teams
const applySwap = (matchups: Matchup[], slots: WeekSlots, swap: Swap) => {
	const { a, b, path } = swap;
	for (const { game, week } of path) {
		setWeek(matchups, slots, game, week, undefined);
	}
	for (const { game, week } of path) {
		setWeek(matchups, slots, game, week === a ? b : a, game);
	}
};

// Assigns the game to a week, swapping two weeks along a chain of games if no week is free for both teams. False if every swap loops back to the other team.
const placeGame = (matchups: Matchup[], slots: WeekSlots, game: number) => {
	const matchup = matchups[game]!;
	const free0 = freeWeeks(slots.get(matchup[0])!);
	const free1 = freeWeeks(slots.get(matchup[1])!);
	const shared = free0.filter((w) => free1.includes(w));
	if (shared.length > 0) {
		setWeek(matchups, slots, game, choice(shared), game);
		return true;
	}

	const swap = findSwap(matchups, slots, matchup, free0, free1);
	if (!swap) {
		return false;
	}

	applySwap(matchups, slots, swap);
	setWeek(matchups, slots, game, swap.a, game);
	return true;
};

// The schedule is a flat list and days are cut where a team repeats, so a week's first game must involve a team from the week before. Otherwise games of the next week with two bye teams would slip into the earlier day.
const startWithRepeatedTeam = (
	games: Matchup[],
	week: number,
	weeks: Matchup[][],
) => {
	const previous = new Set((weeks[week - 1] ?? []).flat());
	const first = games.findIndex((game) =>
		game.some((tid) => previous.has(tid)),
	);
	if (first <= 0) {
		return games;
	}
	return [games[first]!, ...games.filter((_, i) => i !== first)];
};

const makeEmptySlots = (matchups: Matchup[]): WeekSlots =>
	new Map(
		[...new Set(matchups.flat())].map((tid) => [
			tid,
			Array.from({ length: NUM_WEEKS }, () => undefined),
		]),
	);

// Each game sits in the slots of both its teams, so it is collected once
const gamesInWeek = (matchups: Matchup[], slots: WeekSlots, week: number) => {
	const games = new Set<number>();
	for (const gameSlots of slots.values()) {
		const game = gameSlots[week];
		if (game !== undefined) {
			games.add(game);
		}
	}
	return [...games].map((game) => matchups[game]!);
};

const tryAssignWeeks = (matchups: Matchup[]) => {
	const slots = makeEmptySlots(matchups);

	const order = matchups.map((_, i) => i);
	shuffle(order);
	if (!order.every((game) => placeGame(matchups, slots, game))) {
		return undefined;
	}

	const weeks = Array.from({ length: NUM_WEEKS }, (_, week) =>
		gamesInWeek(matchups, slots, week),
	);
	return weeks.flatMap(startWithRepeatedTeam);
};

// Spreads the games over 18 weeks so every team plays 17 of them and has exactly one bye. Undefined if no such arrangement was found, which the caller handles by packing the games as tightly as it can.
export const assignWeeksWithByes = (matchups: Matchup[]) => {
	for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
		const weeks = tryAssignWeeks(matchups);
		if (weeks) {
			return weeks;
		}
	}
	return undefined;
};
