// Pure helpers for the neutrality gate, kept free of Node imports so a test in src can load them

export type Sport = "football";
export type NeutralityMode = "neutral" | "off";

export type NeutralityJob = {
	sport: Sport;
	seed: number;
	mode: NeutralityMode;
};

// Fingerprints of the simulation with no GM traits in play. They move whenever the base engine changes on purpose. The football line was recorded when AI trades in football got intent, which also applies with the feature off.
export const EXPECTED: Record<Sport, Record<number, string>> = {
	football: { 1: "133ab0c5", 2: "31443f90" },
};

const SEEDS = [1, 2];
const MODES: NeutralityMode[] = ["neutral", "off"];
const SPORTS: Sport[] = ["football"];
const FINGERPRINT_PATTERN = /fingerprint=([\da-f]+)/;

export const PROFILE_FILE = "src/test/simProfile.test.ts";

export const parseFingerprint = (output: string): string => {
	const match = FINGERPRINT_PATTERN.exec(output);
	if (!match?.[1]) {
		throw new Error("No fingerprint line in the profile output");
	}
	return match[1];
};

export const buildJobs = (): NeutralityJob[] =>
	SPORTS.flatMap((sport) =>
		SEEDS.flatMap((seed) => MODES.map((mode) => ({ sport, seed, mode }))),
	);

export type JobResult = { job: NeutralityJob; fingerprint: string };

export const compareFingerprints = (results: readonly JobResult[]) => {
	const rows = results.map(({ job, fingerprint }) => {
		const expected = EXPECTED[job.sport][job.seed] ?? "";
		return { ...job, fingerprint, expected, match: fingerprint === expected };
	});
	return { rows, allMatch: rows.every((row) => row.match) };
};
