import { pickWeightedBy, shuffleInPlace, type Rng } from "@fne/kernel";
import type { CollegeTeam } from "../types.ts";

export type ScheduledGame = {
	week: number;
	home: number;
	away: number;
	conference: boolean;
	neutral?: boolean;
	// Postseason games say what they are
	label?: string;
};

type Pair = { a: number; b: number; conference: boolean };

export const REGULAR_WEEKS = 13;
export const GAMES_PER_TEAM = 12;
export const CONFERENCE_GAMES = 8;

// With fewer programs than this a team cannot find twelve different opponents, so the world plays a repeated round robin
const SMALL_WORLD = GAMES_PER_TEAM + 2;
const MAX_TRIES = 200;
// How strongly a non-conference pairing prefers a gap in prestige, which is what gives strong programs a few weak opponents
const GAP_WEIGHT = 2.5;
const MAX_PRESTIGE = 100;
const WEEKS = Array.from({ length: REGULAR_WEEKS }, (_, i) => i + 1);

const shuffled = <T>(rng: Rng, items: readonly T[]) => {
	const copy = [...items];
	shuffleInPlace(copy, rng);
	return copy;
};

const sameConference = (a: CollegeTeam, b: CollegeTeam) =>
	a.conference === b.conference;

const sameDivision = (a: CollegeTeam, b: CollegeTeam) =>
	sameConference(a, b) && a.division === b.division;

const pairOf = (a: CollegeTeam, b: CollegeTeam): Pair => ({
	a: a.ctid,
	b: b.ctid,
	conference: sameConference(a, b),
});

type Book = { count: Map<number, number>; met: Set<string> };

const metKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

const openBook = (teams: CollegeTeam[]): Book => ({
	count: new Map(teams.map((team) => [team.ctid, 0])),
	met: new Set(),
});

const record = (book: Book, pair: Pair) => {
	book.count.set(pair.a, book.count.get(pair.a)! + 1);
	book.count.set(pair.b, book.count.get(pair.b)! + 1);
	book.met.add(metKey(pair.a, pair.b));
};

const divisionPairs = (teams: CollegeTeam[]) =>
	teams.flatMap((a, i) =>
		teams
			.slice(i + 1)
			.filter((b) => sameDivision(a, b))
			.map((b) => pairOf(a, b)),
	);

const mostNeeded = (
	rng: Rng,
	teams: CollegeTeam[],
	need: Map<number, number>,
) => {
	const open = shuffled(rng, teams).filter((team) => need.get(team.ctid)! > 0);
	return open.sort((a, b) => need.get(b.ctid)! - need.get(a.ctid)!)[0];
};

// Each program needs enough games against the other division to reach eight in its conference. Divisions differ in size, so some end at seven or nine.
const crossoverPairs = (rng: Rng, members: CollegeTeam[]) => {
	const sizeOf = (team: CollegeTeam) =>
		members.filter((other) => sameDivision(team, other)).length;
	const need = new Map(
		members.map((team) => [team.ctid, CONFERENCE_GAMES - (sizeOf(team) - 1)]),
	);
	const pairs: Pair[] = [];
	for (;;) {
		const a = mostNeeded(rng, members, need);
		const rest = members.filter(
			(b) => a && !sameDivision(a, b) && !pairs.some((p) => isPair(p, a, b)),
		);
		const b = mostNeeded(rng, rest, need);
		if (!a || !b) {
			return pairs;
		}
		pairs.push(pairOf(a, b));
		need.set(a.ctid, need.get(a.ctid)! - 1);
		need.set(b.ctid, need.get(b.ctid)! - 1);
	}
};

const isPair = (pair: Pair, a: CollegeTeam, b: CollegeTeam) =>
	metKey(pair.a, pair.b) === metKey(a.ctid, b.ctid);

const conferencePairs = (rng: Rng, teams: CollegeTeam[]) => {
	const names = [...new Set(teams.map((team) => team.conference))];
	const crossovers = names.flatMap((name) =>
		crossoverPairs(
			rng,
			teams.filter((team) => team.conference === name),
		),
	);
	return [...divisionPairs(teams), ...crossovers];
};

const gapWeight = (a: CollegeTeam, b: CollegeTeam) =>
	Math.exp((GAP_WEIGHT * Math.abs(a.prestige - b.prestige)) / MAX_PRESTIGE);

const openGames = (book: Book, team: CollegeTeam) =>
	GAMES_PER_TEAM - book.count.get(team.ctid)!;

// One draw of the games outside the conference, or nothing when the last programs left cannot be paired
const fillOutside = (rng: Rng, teams: CollegeTeam[], book: Book) => {
	const pairs: Pair[] = [];
	for (;;) {
		const open = shuffled(rng, teams).filter(
			(team) => openGames(book, team) > 0,
		);
		const a = open.sort((x, y) => openGames(book, y) - openGames(book, x))[0];
		if (!a) {
			return pairs;
		}
		const partners = open.filter(
			(b) => !sameConference(a, b) && !book.met.has(metKey(a.ctid, b.ctid)),
		);
		if (partners.length === 0) {
			return undefined;
		}
		const pair = pairOf(
			a,
			pickWeightedBy(rng, partners, (b) => gapWeight(a, b))!,
		);
		pairs.push(pair);
		record(book, pair);
	}
};

const copyBook = (book: Book): Book => ({
	count: new Map(book.count),
	met: new Set(book.met),
});

const retry = <T>(what: string, attempt: () => T | undefined): T => {
	for (let tries = 0; tries < MAX_TRIES; tries++) {
		const result = attempt();
		if (result !== undefined) {
			return result;
		}
	}
	throw new Error(`No ${what} found in ${MAX_TRIES} tries`);
};

const allPairs = (rng: Rng, teams: CollegeTeam[]) => {
	const inside = conferencePairs(rng, teams);
	const book = openBook(teams);
	inside.forEach((pair) => record(book, pair));
	const outside = retry("non-conference schedule", () =>
		fillOutside(rng, teams, copyBook(book)),
	);
	return [...outside, ...shuffled(rng, inside)];
};

// For each program, the game it plays in each week
type Calendar = Map<number, (Pair | undefined)[]>;

const freeWeeks = (calendar: Calendar, ctid: number) =>
	WEEKS.filter((week) => calendar.get(ctid)![week] === undefined);

const place = (calendar: Calendar, pair: Pair, week: number) => {
	calendar.get(pair.a)![week] = pair;
	calendar.get(pair.b)![week] = pair;
};

const otherEnd = (pair: Pair, ctid: number) =>
	pair.a === ctid ? pair.b : pair.a;

// The games reached from a program by following weeks `first` and `second` in turn
const chain = (
	calendar: Calendar,
	from: number,
	first: number,
	second: number,
) => {
	const games: Pair[] = [];
	let [at, week] = [from, first];
	for (
		let game = calendar.get(at)![week];
		game;
		game = calendar.get(at)![week]
	) {
		games.push(game);
		at = otherEnd(game, at);
		week = week === first ? second : first;
	}
	return { games, end: at };
};

const weekOf = (calendar: Calendar, pair: Pair) =>
	calendar.get(pair.a)!.indexOf(pair);

const swapWeeks = (calendar: Calendar, games: Pair[], a: number, b: number) => {
	const moves = games.map((game) => {
		const from = weekOf(calendar, game);
		return { game, from, to: from === a ? b : a };
	});
	moves.forEach(({ game, from }) => {
		calendar.get(game.a)![from] = undefined;
		calendar.get(game.b)![from] = undefined;
	});
	moves.forEach(({ game, to }) => place(calendar, game, to));
};

// When two programs share no free week, the games of one of them are moved along a chain of two weeks until they do
const makeRoom = (calendar: Calendar, pair: Pair) => {
	for (const a of freeWeeks(calendar, pair.a)) {
		for (const b of freeWeeks(calendar, pair.b)) {
			const { games, end } = chain(calendar, pair.b, a, b);
			if (end !== pair.a) {
				swapWeeks(calendar, games, a, b);
				return a;
			}
		}
	}
	return undefined;
};

const sharedWeek = (rng: Rng, calendar: Calendar, pair: Pair) => {
	const free = freeWeeks(calendar, pair.b);
	const shared = freeWeeks(calendar, pair.a).filter((week) =>
		free.includes(week),
	);
	if (shared.length === 0) {
		return makeRoom(calendar, pair);
	}
	// Games outside the conference open the season, and conference play fills the rest
	return pair.conference
		? shared[Math.floor(rng() * shared.length)]
		: shared[0];
};

const assignWeeks = (rng: Rng, teams: CollegeTeam[], pairs: Pair[]) => {
	const calendar: Calendar = new Map(teams.map((team) => [team.ctid, []]));
	for (const pair of pairs) {
		const week = sharedWeek(rng, calendar, pair);
		if (week === undefined) {
			return undefined;
		}
		place(calendar, pair, week);
	}
	return pairs.map((pair) => ({ pair, week: weekOf(calendar, pair) }));
};

type Placed = { pair: Pair; week: number };

const withHosts = (rng: Rng, placed: Placed[]): ScheduledGame[] => {
	const balance = new Map<number, number>();
	const of = (ctid: number) => balance.get(ctid) ?? 0;
	return [...placed]
		.sort((x, y) => x.week - y.week)
		.map(({ pair, week }) => {
			const lean = of(pair.a) - of(pair.b) || rng() - 0.5;
			const [home, away] = lean < 0 ? [pair.a, pair.b] : [pair.b, pair.a];
			balance.set(home, of(home) + 1);
			balance.set(away, of(away) - 1);
			return { week, home, away, conference: pair.conference };
		});
};

// Rounds of a round robin by the circle method, repeated until every program has its games
const roundRobin = (rng: Rng, teams: CollegeTeam[]): Placed[] => {
	const ring: (CollegeTeam | undefined)[] = shuffled(rng, teams);
	if (ring.length % 2 === 1) {
		ring.push(undefined);
	}
	const half = ring.length / 2;
	return WEEKS.slice(0, GAMES_PER_TEAM).flatMap((week) => {
		const turn = (week - 1) % (ring.length - 1);
		const order = [ring[0], ...rotate(ring.slice(1), turn)];
		return order.slice(0, half).flatMap((a, i) => {
			const b = order[order.length - 1 - i];
			return a && b ? [{ pair: pairOf(a, b), week }] : [];
		});
	});
};

const rotate = <T>(items: T[], by: number) => [
	...items.slice(by),
	...items.slice(0, by),
];

export const buildSchedule = (
	rng: Rng,
	teams: CollegeTeam[],
): ScheduledGame[] => {
	if (teams.length < SMALL_WORLD) {
		return withHosts(rng, roundRobin(rng, teams));
	}
	const pairs = allPairs(rng, teams);
	return withHosts(
		rng,
		retry("week for every game", () =>
			assignWeeks(rng, teams, shuffledByKind(rng, pairs)),
		),
	);
};

const shuffledByKind = (rng: Rng, pairs: Pair[]) => [
	...shuffled(
		rng,
		pairs.filter((pair) => !pair.conference),
	),
	...shuffled(
		rng,
		pairs.filter((pair) => pair.conference),
	),
];
