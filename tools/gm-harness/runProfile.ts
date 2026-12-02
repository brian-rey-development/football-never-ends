import { spawn } from "node:child_process";
import { PROFILE_FILE, type NeutralityMode } from "./neutralityParse.ts";

export type ProfileRun = {
	seed: number;
	mode: NeutralityMode;
	seasons?: number;
};

const VITEST_ARGS = [
	"exec",
	"vitest",
	"--run",
	"--project",
	"football",
	"--silent=false",
	PROFILE_FILE,
];

const profileEnv = ({ seed, mode, seasons }: ProfileRun) => ({
	...process.env,
	PROFILE_SIM: "1",
	PROFILE_SEED: String(seed),
	PROFILE_TRAITS: mode,
	...(seasons === undefined ? {} : { PROFILE_SEASONS: String(seasons) }),
});

export const runProfile = (run: ProfileRun): Promise<string> =>
	new Promise((resolve, reject) => {
		const child = spawn("pnpm", VITEST_ARGS, {
			env: profileEnv(run),
		});
		let output = "";
		const collect = (chunk: Buffer) => (output += chunk.toString());
		child.stdout.on("data", collect);
		child.stderr.on("data", collect);
		child.on("error", reject);
		child.on("close", (code) => {
			if (code === 0) {
				resolve(output);
				return;
			}
			reject(new Error(`profile run exited with code ${code}\n${output}`));
		});
	});
