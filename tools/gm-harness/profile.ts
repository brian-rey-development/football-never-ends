import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { formatSummary, type CpuProfile } from "./profileSummary.ts";

const PROFILE_TEST = "src/test/harness/profile.test.ts";
const OUT = resolve("tools/gm-harness/results-profile/league.cpuprofile");

const runProfile = (seasons: string) =>
	new Promise<number>((done, reject) => {
		const child = spawn(
			"pnpm",
			["exec", "vitest", "--run", "--project", "football", PROFILE_TEST],
			{
				env: { ...process.env, GM_PROFILE_OUT: OUT, GM_SEASONS: seasons },
				stdio: "inherit",
			},
		);
		child.on("error", reject);
		child.on("close", (code) => done(code ?? 1));
	});

// pnpm gm-harness:profile [seasons], one feature off league of seed 1
await mkdir(resolve(OUT, ".."), { recursive: true });
const code = await runProfile(process.argv[2] ?? "3");
if (code === 0) {
	console.log(
		formatSummary(JSON.parse(await readFile(OUT, "utf8")) as CpuProfile),
	);
}
process.exit(code);
