import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import { REAL_NFL_EXECUTIVES } from "./realExecutives.ts";
import { sampleCumSum } from "../kernel/rng.ts";

const MAX_NAME_ATTEMPTS = 50;
const PREFERRED_COUNTRY = "USA";
const DIACRITICS = /\p{M}/gu;

type ExecutiveName = { firstName: string; lastName: string };
type CountryNames = PlayerBioInfoProcessed["countries"][string];

const WHITESPACE = /\s+/g;
const NO_USABLE_NAME = "No usable executive name in the name pool";

const normalize = (value: string) =>
	value
		.normalize("NFD")
		.replace(DIACRITICS, "")
		.toLowerCase()
		.replace(WHITESPACE, " ")
		.trim();

export const executiveNameKey = (firstName: string, lastName: string) =>
	normalize(`${firstName} ${lastName}`);

const REAL_KEYS: ReadonlySet<string> = new Set(
	REAL_NFL_EXECUTIVES.map(normalize),
);

export const isRealExecutiveName = (first: string, last: string) =>
	REAL_KEYS.has(executiveNameKey(first, last));

const hasNames = (pool: CountryNames | undefined): pool is CountryNames =>
	pool !== undefined && pool.first.length > 0 && pool.last.length > 0;

const topCountry = (bio: PlayerBioInfoProcessed) => {
	let best: { name: string; weight: number } | undefined;
	let previous = 0;
	for (const [name, cumulative] of bio.frequencies) {
		const weight = cumulative - previous;
		previous = cumulative;
		if (hasNames(bio.countries[name]) && (!best || weight > best.weight)) {
			best = { name, weight };
		}
	}
	return best?.name;
};

const findPool = (bio: PlayerBioInfoProcessed): CountryNames | undefined => {
	const preferred = bio.countries[PREFERRED_COUNTRY];
	if (hasNames(preferred)) {
		return preferred;
	}
	const top = topCountry(bio);
	return top === undefined ? undefined : bio.countries[top];
};

export const hasUsableNamePool = (bio: PlayerBioInfoProcessed) =>
	findPool(bio) !== undefined;

const pickCountry = (bio: PlayerBioInfoProcessed) => {
	const pool = findPool(bio);
	if (pool === undefined) {
		throw new Error(NO_USABLE_NAME);
	}
	return pool;
};

const isTaken = (name: ExecutiveName, taken: ReadonlySet<string>) =>
	taken.has(executiveNameKey(name.firstName, name.lastName));

const isReal = (name: ExecutiveName) =>
	isRealExecutiveName(name.firstName, name.lastName);

const firstUsableInPool = (pool: CountryNames): ExecutiveName => {
	for (const [firstName] of pool.first) {
		for (const [lastName] of pool.last) {
			if (!isRealExecutiveName(firstName, lastName)) {
				return { firstName, lastName };
			}
		}
	}
	throw new Error(NO_USABLE_NAME);
};

const drawOne = (rng: () => number, pool: CountryNames): ExecutiveName => ({
	firstName: sampleCumSum(rng, pool.first),
	lastName: sampleCumSum(rng, pool.last),
});

export const drawExecutiveName = (
	rng: () => number,
	bio: PlayerBioInfoProcessed,
	taken: ReadonlySet<string>,
): ExecutiveName => {
	const pool = pickCountry(bio);
	let fallback: ExecutiveName | undefined;
	for (let attempt = 0; attempt < MAX_NAME_ATTEMPTS; attempt++) {
		const draw = drawOne(rng, pool);
		if (isReal(draw)) {
			continue;
		}
		if (!isTaken(draw, taken)) {
			return draw;
		}
		fallback = draw;
	}
	return fallback ?? firstUsableInPool(pool);
};
