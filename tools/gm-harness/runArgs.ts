// Pure argument handling for the driver, free of Node imports so a test in src can load it

export type HarnessMode = "drawn" | "off" | "extreme";

export type RunArgs = {
	seeds: number[];
	modes: HarnessMode[];
	seasons: number;
	// Undefined sizes the pool from the free cores, see autoJobs
	jobs: number | undefined;
	skipGates: boolean;
	// Short leagues for iterating on a knob, with the gate rows that need a full length league left out. A final confirmation is the same command without it.
	fast: boolean;
	// Adds the extreme trait stress leagues to the round
	stress: boolean;
	// Feature off leagues are reused from earlier rounds while nothing but the executive code changed
	cache: boolean;
	out: string | undefined;
	// Reads the result files and prints how many events a GM makes, without playing a league
	census: boolean;
	// The leagues also keep the rows pnpm gm-harness:scorecard reads
	scorecard: boolean;
	// GMs can be fired and retire, which the GM turnover rows need and the trait gates cannot follow
	turnover: boolean;
};

const DEFAULT_SEEDS = [1, 2, 3, 4, 5, 6];
const DEFAULT_SEASONS = 10;
const FAST_SEASONS = 4;
const STRESS_SEEDS = [1, 2, 3];
const STRESS_SEASONS = 5;
const MIN_JOBS = 4;
const MAX_JOBS = 8;
const DEFAULT_MODES: readonly HarnessMode[] = ["drawn", "off"];
// Extreme is a stress run, so it is only played when asked for
const MODES: readonly HarnessMode[] = [...DEFAULT_MODES, "extreme"];

const parseSeeds = (text: string): number[] => {
	const range = /^(\d+)-(\d+)$/.exec(text);
	if (range) {
		const [first, last] = [Number(range[1]), Number(range[2])];
		return Array.from({ length: last - first + 1 }, (_, i) => first + i);
	}
	const list = text.split(",").map(Number);
	if (list.length === 0 || list.some((n) => !Number.isInteger(n))) {
		throw new Error(`--seeds must look like 1-6 or 1,3,5, got "${text}"`);
	}
	return list;
};

const parseModes = (text: string): HarnessMode[] =>
	text.split(",").map((raw) => {
		const mode = MODES.find((candidate) => candidate === raw);
		if (!mode) {
			throw new Error(`Unknown mode "${raw}", use ${MODES.join(" or ")}`);
		}
		return mode;
	});

const parseCount = (flag: string, text: string | undefined): number => {
	const value = Number(text);
	if (!Number.isInteger(value) || value < 1) {
		throw new Error(`${flag} needs a positive integer, got "${text}"`);
	}
	return value;
};

const parseText = (flag: string, text: string | undefined): string => {
	if (!text || text.startsWith("--")) {
		throw new Error(`${flag} needs a value`);
	}
	return text;
};

export const parseRunArgs = (argv: readonly string[]): RunArgs => {
	const args: RunArgs = {
		seeds: DEFAULT_SEEDS,
		modes: [...DEFAULT_MODES],
		seasons: DEFAULT_SEASONS,
		jobs: undefined,
		skipGates: false,
		fast: false,
		stress: false,
		cache: true,
		out: undefined,
		census: false,
		scorecard: false,
		turnover: false,
	};
	let seasonsGiven = false;
	for (let i = 0; i < argv.length; i++) {
		const flag = argv[i];
		const value = argv[i + 1];
		if (flag === "--skip-gates") {
			args.skipGates = true;
		} else if (flag === "--census") {
			args.census = true;
		} else if (flag === "--scorecard") {
			args.scorecard = true;
		} else if (flag === "--turnover") {
			args.turnover = true;
		} else if (flag === "--fast") {
			args.fast = true;
		} else if (flag === "--stress") {
			args.stress = true;
		} else if (flag === "--no-cache") {
			args.cache = false;
		} else if (flag === "--out") {
			args.out = parseText(flag, value);
			i++;
		} else if (flag === "--seeds") {
			args.seeds = parseSeeds(value ?? "");
			i++;
		} else if (flag === "--modes") {
			args.modes = parseModes(value ?? "");
			i++;
		} else if (flag === "--seasons") {
			args.seasons = parseCount(flag, value);
			seasonsGiven = true;
			i++;
		} else if (flag === "--jobs") {
			args.jobs = parseCount(flag, value);
			i++;
		} else if (flag !== "--") {
			throw new Error(`Unknown argument ${flag}`);
		}
	}
	if (args.fast && !seasonsGiven) {
		args.seasons = FAST_SEASONS;
	}
	return args;
};

export const resultFileName = (mode: HarnessMode, seed: number) =>
	`${mode}-${seed}.json`;

export type Job = {
	mode: HarnessMode;
	seed: number;
	seasons: number;
	scorecard: boolean;
	turnover: boolean;
};

// Longest leagues first, so the last wave of the pool is not left waiting for one long run
export const planJobs = (args: RunArgs): Job[] => {
	const jobs: Job[] = args.seeds.flatMap((seed) =>
		args.modes.map((mode) => ({
			mode,
			seed,
			seasons: args.seasons,
			scorecard: args.scorecard,
			turnover: args.turnover,
		})),
	);
	if (args.stress && !args.modes.includes("extreme")) {
		jobs.push(
			...STRESS_SEEDS.map((seed) => ({
				mode: "extreme" as const,
				seed,
				seasons: STRESS_SEASONS,
				scorecard: false,
				turnover: false,
			})),
		);
	}
	return jobs.toSorted((a, b) => b.seasons - a.seasons);
};

// One league is about one core, so the pool takes what the machine has free but never less than before, and no more than memory and the other sessions can bear
export const autoJobs = (cores: number, load: number) =>
	Math.min(MAX_JOBS, Math.max(MIN_JOBS, Math.floor(cores - load)));
