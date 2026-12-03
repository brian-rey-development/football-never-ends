import { PLAYER } from "../../common/constants.ts";
import { last } from "@fne/kernel";
import { withSeededRandom } from "../helpers.ts";
import { createSimLeague, PRO_ONLY } from "../smoke-helpers.ts";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import { ALL_POSITIONS, getPriorAge } from "@fne/football/scouting";
import remove from "../../worker/core/league/remove.ts";

const PRIOR_FIRST_AGE = 18;
const PRIOR_LAST_AGE = 40;
const AGES = PRIOR_LAST_AGE - PRIOR_FIRST_AGE + 1;

// An age with fewer players than this says little of a group, so it takes what the nearest age with enough players gave
const PRIOR_MIN_PLAYERS = 30;

const PRIOR_KINDS = ["prospect", "pro"] as const;
type PriorKind = (typeof PRIOR_KINDS)[number];

type Moments = {
	n: number;
	ovr: number;
	ovrSquares: number;
	pot: number;
	potSquares: number;
};

const emptyMoments = (): Moments => ({
	n: 0,
	ovr: 0,
	ovrSquares: 0,
	pot: 0,
	potSquares: 0,
});

type Population = Map<string, Moments[]>;

const getAges = (population: Population, name: string) => {
	let ages = population.get(name);
	if (!ages) {
		ages = Array.from({ length: AGES }, emptyMoments);
		population.set(name, ages);
	}
	return ages;
};

const addMoments = (moments: Moments, row: { ovr: number; pot: number }) => {
	moments.n += 1;
	moments.ovr += row.ovr;
	moments.ovrSquares += row.ovr ** 2;
	moments.pot += row.pot;
	moments.potSquares += row.pot ** 2;
};

const ageIndex = (age: number) =>
	Math.max(0, Math.min(AGES - 1, age - PRIOR_FIRST_AGE));

const addPlayer = (
	population: Population,
	kind: PriorKind,
	row: { pos: string; ovr: number; pot: number },
	age: number,
) => {
	const { pos } = row;
	const names = pos === ALL_POSITIONS ? [pos] : [pos, ALL_POSITIONS];
	for (const name of names) {
		addMoments(getAges(population, `${kind}:${name}`)[ageIndex(age)]!, row);
	}
};

const collect = async (population: Population) => {
	for (const p of await idb.cache.players.getAll()) {
		const row = last(p.ratings);
		if (p.tid === PLAYER.UNDRAFTED) {
			addPlayer(
				population,
				"prospect",
				row,
				getPriorAge(p, row, g.get("season")),
			);
		} else if (p.tid >= PLAYER.FREE_AGENT) {
			addPlayer(population, "pro", row, getPriorAge(p, row, g.get("season")));
		}
	}
};

const supported = (moments: Moments, value: () => number) =>
	moments.n >= PRIOR_MIN_PLAYERS ? value() : undefined;

const mean = (moments: Moments, sum: number) => sum / moments.n;

const sd = (moments: Moments, sum: number, squares: number) =>
	Math.sqrt(Math.max(0, (squares - (sum * sum) / moments.n) / (moments.n - 1)));

const fillGaps = (values: readonly (number | undefined)[], name: string) => {
	const known = values.flatMap((value, i) => (value === undefined ? [] : [i]));
	if (known.length === 0) {
		throw new Error(`No age has ${PRIOR_MIN_PLAYERS} players in ${name}`);
	}
	return values.map((value, i) => {
		if (value !== undefined) {
			return value;
		}
		const nearest = known.reduce((best, j) =>
			Math.abs(j - i) < Math.abs(best - i) ? j : best,
		);
		return values[nearest]!;
	});
};

const summarize = (ages: readonly Moments[], name: string) => ({
	ovrMean: fillGaps(
		ages.map((m) => supported(m, () => mean(m, m.ovr))),
		name,
	),
	ovrSd: fillGaps(
		ages.map((m) => supported(m, () => sd(m, m.ovr, m.ovrSquares))),
		name,
	),
	potMean: fillGaps(
		ages.map((m) => supported(m, () => mean(m, m.pot))),
		name,
	),
	potSd: fillGaps(
		ages.map((m) => supported(m, () => sd(m, m.pot, m.potSquares))),
		name,
	),
	players: ages.map((m) => m.n),
});

// The table is measured in leagues seeded 1 to this, so a test that judges what is done with the prior seeds its leagues past it
export const PRIOR_LEAGUES = 12;

// The mean and sd of ovr and of pot at each age for each position, of the prospects of a draft class and of the players of a league, in leagues the game creates. This is what is known of a player before anyone has looked at him, and none of it is read from the league being played.
export const measurePrior = async (leagues: number) => {
	const population: Population = new Map();
	for (let seed = 1; seed <= leagues; seed++) {
		await withSeededRandom(seed, async () => {
			// The draft class measured is the one the pro league generates, which a college league would keep in college
			await createSimLeague("Prior", PRO_ONLY);
			await collect(population);
			await remove(g.get("lid"));
		});
	}
	return {
		firstAge: PRIOR_FIRST_AGE,
		groups: Object.fromEntries(
			[...population].map(([name, ages]) => [name, summarize(ages, name)]),
		),
	};
};
