import { fmix32 } from "@fne/kernel";
import {
	getEnabledJerseyNumbers,
	getJerseyNumberWeightsForPos,
} from "../../../../common/jerseyNumbers.ts";
import type { JerseyNumberWeights } from "../../../../common/types/player.ts";
import {
	getJerseyNumbers,
	steadyJerseyNumber,
} from "../../player/genJerseyNumber.ts";

// The number a college player wears, before his first offseason gives him one for good
export const collegeJerseyNumber = (p: {
	pid: number;
	pos: string;
	jerseyNumber?: string;
}) => p.jerseyNumber ?? steadyJerseyNumber(p.pid, p.pos);

export type NumberedPlayer = {
	pid: number;
	pos: string;
	intakeSeason: number;
	jerseyNumber: string | undefined;
};

const HASH_RANGE = 2 ** 32;
const NUMBER_SPREAD = 1000;

// A fixed mix of a player and a number, so the numbers a roster gets never take a draw from the seeded streams
const mixed = (pid: number, number: string) => {
	return (
		(fmix32(Math.imul(pid, NUMBER_SPREAD) + Number.parseInt(number, 10)) + 1) /
		(HASH_RANGE + 1)
	);
};

// A weighted draw with fixed keys, where a number's chance follows its weight as in genJerseyNumber
const pickFor = (
	pid: number,
	numbers: string[],
	weights: JerseyNumberWeights,
) => {
	const key = (n: string) => mixed(pid, n) ** (1 / weights[n]!);
	return numbers.reduce((best, n) => (key(n) > key(best) ? n : best));
};

const freshNumber = (p: NumberedPlayer, taken: ReadonlySet<string>) => {
	const steady = steadyJerseyNumber(p.pid, p.pos);
	if (steady !== undefined && !taken.has(steady)) {
		return steady;
	}
	const free = (weights: JerseyNumberWeights) =>
		getEnabledJerseyNumbers(weights).filter((n) => !taken.has(n));
	const source = getJerseyNumbers();
	for (const weights of [
		getJerseyNumberWeightsForPos(source, p.pos),
		source.default,
	]) {
		const numbers = free(weights);
		if (numbers.length > 0) {
			return pickFor(p.pid, numbers, weights);
		}
	}
	// A roster past a hundred players shares numbers, as college teams do between players who are never on the field together
	return (
		steady ??
		pickFor(p.pid, getEnabledJerseyNumbers(source.default), source.default)
	);
};

// When two teammates hold one number the longer-serving keeps it, and a player without one starts from the number his portrait has shown
export const rosterNumbers = (roster: readonly NumberedPlayer[]) => {
	const ordered = roster.toSorted(
		(a, b) => a.intakeSeason - b.intakeSeason || a.pid - b.pid,
	);
	const numbers = new Map<number, string>();
	const taken = new Set<string>();
	for (const p of ordered) {
		if (p.jerseyNumber !== undefined && !taken.has(p.jerseyNumber)) {
			numbers.set(p.pid, p.jerseyNumber);
			taken.add(p.jerseyNumber);
		}
	}
	for (const p of ordered.filter((p) => !numbers.has(p.pid))) {
		const number = freshNumber(p, taken);
		numbers.set(p.pid, number);
		taken.add(number);
	}
	return numbers;
};
