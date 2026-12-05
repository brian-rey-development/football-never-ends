export type Mode = { name: "quick" | "full"; games: number; seed: number };

export const QUICK: Mode = { name: "quick", games: 400, seed: 1 };
export const FULL: Mode = { name: "full", games: 2000, seed: 1 };

export type Options = { mode: Mode; report: boolean };

const SEED_FLAG = /^--seed=(\d+)$/;

const readSeed = (args: readonly string[]) => {
	const flag = args.map((a) => SEED_FLAG.exec(a)).find((m) => m !== null);
	return flag === undefined ? undefined : Number(flag[1]);
};

const isKnown = (arg: string) =>
	arg === "--full" || arg === "--report" || SEED_FLAG.test(arg);

export const parseArgs = (args: readonly string[]): Options => {
	const unknown = args.filter((a) => !isKnown(a));
	if (unknown.length > 0) {
		throw new Error(
			`Unknown arguments ${unknown.join(" ")}. Use --full, --report or --seed=<n>`,
		);
	}
	const base = args.includes("--full") ? FULL : QUICK;
	return {
		mode: { ...base, seed: readSeed(args) ?? base.seed },
		report: args.includes("--report"),
	};
};
