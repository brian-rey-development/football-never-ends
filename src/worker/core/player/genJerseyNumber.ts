import { goldenHash, uint32ToUnit, last } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { range } from "../../../common/utils.ts";
import type { NonEmptyArray } from "@fne/kernel";
import {
	getEnabledJerseyNumbers,
	getJerseyNumberWeightsForPos,
	isJerseyNumberEnabled,
} from "../../../common/jerseyNumbers.ts";
import { choice } from "../../../common/random.ts";
import { defaultJerseyNumbers } from "./defaultJerseyNumbers.ts";

export const getJerseyNumbers = () => {
	return g.get("jerseyNumbers") ?? defaultJerseyNumbers;
};

export const isJerseyNumberAllowedForPos = (
	jerseyNumber: string,
	pos: string,
) => {
	return isJerseyNumberEnabled(
		getJerseyNumberWeightsForPos(getJerseyNumbers(), pos),
		jerseyNumber,
	);
};

export const getTeammateJerseyNumbers = async (
	tid: number,
	pidsIgnore: number[],
) => {
	if (tid < 0) {
		return [];
	}

	const pidsIgnoreSet = new Set(pidsIgnore);
	const teammates = (
		await idb.cache.players.indexGetAll("playersByTid", tid)
	).filter((p) => !pidsIgnoreSet.has(p.pid));
	return teammates.flatMap((p) => (p.jerseyNumber ? [p.jerseyNumber] : []));
};

// Retired numbers belonging to pidsAllowed are not included, so they can still be worn
const getRetiredJerseyNumbers = async (
	tid: number,
	pidsAllowed: number[] = [],
) => {
	if (tid < 0) {
		return [];
	}

	const t = await idb.cache.teams.get(tid);
	return (t?.retiredJerseyNumbers ?? [])
		.filter((row) => row.pid === undefined || !pidsAllowed.includes(row.pid))
		.map((row) => row.number);
};

// Numbers worn by teammates (other than pidsIgnore) or retired by the team (except for pidsRetiredAllowed)
export const getUnavailableJerseyNumbers = async (
	tid: number,
	pidsIgnore: number[],
	pidsRetiredAllowed: number[] = [],
) => {
	return new Set([
		...(await getTeammateJerseyNumbers(tid, pidsIgnore)),
		...(await getRetiredJerseyNumbers(tid, pidsRetiredAllowed)),
	]);
};

// When every number in the settings is taken, pick from 100-199, then 200-299, etc.
const genOverflowJerseyNumber = (taken: Set<string>) => {
	for (let prefix = 1; ; prefix++) {
		const candidates = range(prefix * 100, (prefix + 1) * 100)
			.map(String)
			.filter((jerseyNumber) => !taken.has(jerseyNumber));
		if (candidates.length > 0) {
			return choice(candidates);
		}
	}
};

type Availability = (jerseyNumber: string) => boolean;

// Position ranges are strict, and within them some numbers are more common than others
const pickPositionJerseyNumber = (
	source: ReturnType<typeof getJerseyNumbers>,
	pos: string,
	isAvailable: Availability,
) => {
	const weights = getJerseyNumberWeightsForPos(source, pos);
	const candidates = getEnabledJerseyNumbers(weights).filter(isAvailable);
	return candidates.length > 0
		? choice(candidates, (jerseyNumber) => weights[jerseyNumber]!)
		: undefined;
};

const pickAvailableJerseyNumber = (pos: string, taken: Set<string>): string => {
	const isAvailable = (jerseyNumber: string) => !taken.has(jerseyNumber);
	const source = getJerseyNumbers();
	const fromPosition = pickPositionJerseyNumber(source, pos, isAvailable);
	if (fromPosition !== undefined) {
		return fromPosition;
	}

	// No position number available, so fall back to any default number, ignoring frequencies since this is already an unusual situation
	const defaults = getEnabledJerseyNumbers(source.default).filter(isAvailable);
	return defaults.length > 0
		? choice(defaults)
		: genOverflowJerseyNumber(taken);
};

type JerseyNumberPlayer = {
	pid?: number;
	tid: number;
	jerseyNumber?: string;
	ratings: NonEmptyArray<{ pos: string }>;
	stats: { jerseyNumber?: string }[];
};

const getTakenJerseyNumbers = async (
	p: JerseyNumberPlayer,
	teamNumbers: string[] | undefined,
	retiredNumbers: string[] | undefined,
) => {
	const pidsIgnore = p.pid !== undefined ? [p.pid] : [];
	return new Set([
		...(teamNumbers ?? (await getTeammateJerseyNumbers(p.tid, pidsIgnore))),
		...(retiredNumbers ?? (await getRetiredJerseyNumbers(p.tid))),
	]);
};

// When teamNumbers is undefined, it'll read from the database to find what it should be. But that won't work during league creation. Also sometimes teamNumbers needs to be overwritten, like when processing trades. Keeps the old jersey number if it is available, even if it's not in the settings or not allowed for the player's position
const genJerseyNumber = async (
	p: JerseyNumberPlayer,
	teamNumbers?: string[],
	retiredNumbers?: string[],
): Promise<string> => {
	const prevJerseyNumber = helpers.getJerseyNumber(p);
	if (p.tid < 0 && prevJerseyNumber !== undefined) {
		return prevJerseyNumber;
	}

	const taken = await getTakenJerseyNumbers(p, teamNumbers, retiredNumbers);
	if (prevJerseyNumber && !taken.has(prevJerseyNumber)) {
		return prevJerseyNumber;
	}
	return pickAvailableJerseyNumber(last(p.ratings).pos, taken);
};

// A player who was never given a number, like one still in college, always shows the same one, picked by his id from his position's numbers
export const steadyJerseyNumber = (pid: number, pos: string) => {
	const weights = getJerseyNumberWeightsForPos(getJerseyNumbers(), pos);
	const numbers = getEnabledJerseyNumbers(weights);
	const total = numbers.reduce((sum, number) => sum + weights[number]!, 0);
	let target = uint32ToUnit(goldenHash(pid)) * total;
	for (const number of numbers) {
		target -= weights[number]!;
		if (target < 0) {
			return number;
		}
	}
	return numbers.at(-1);
};

export default genJerseyNumber;
