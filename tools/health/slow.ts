import { spawn } from "node:child_process";
import * as z from "zod";
import type { SlowMetrics } from "./ratchet.ts";

const MS_PER_SECOND = 1000;
const PERF_MARKER = "\nperf {";

const perfSchema = z.object({
	sim: z.object({ wallMsMedian: z.number(), cpuMsMedian: z.number() }),
	bundle: z.object({
		jsGzip: z.number(),
		css: z.array(z.object({ gzip: z.number() })),
	}),
});

export const parsePerfOutput = (stdout: string): SlowMetrics => {
	const start = stdout.lastIndexOf(PERF_MARKER);
	if (start === -1) {
		throw new Error("tools/perf.ts printed no perf summary");
	}
	const text = stdout.slice(start + PERF_MARKER.length - 1);
	const { sim, bundle } = perfSchema.parse(JSON.parse(text));
	return {
		simWallMs: sim.wallMsMedian,
		simCpuMs: sim.cpuMsMedian,
		bundleJsGzipBytes: bundle.jsGzip,
		bundleCssGzipBytes: bundle.css.reduce((sum, sheet) => sum + sheet.gzip, 0),
	};
};

type Capture = { ms: number; stdout: string };

const capture = (args: string[]) =>
	new Promise<Capture>((resolve, reject) => {
		const start = Date.now();
		const chunks: string[] = [];
		const child = spawn("pnpm", args, { stdio: ["ignore", "pipe", "inherit"] });
		child.stdout.setEncoding("utf8");
		child.stdout.on("data", (chunk: string) => {
			chunks.push(chunk);
			process.stdout.write(chunk);
		});
		child.on("error", reject);
		child.on("close", (code) =>
			code === 0
				? resolve({ ms: Date.now() - start, stdout: chunks.join("") })
				: reject(new Error(`pnpm ${args.join(" ")} exited with ${code}`)),
		);
	});

export const measureTests = async (): Promise<SlowMetrics> => {
	const { ms } = await capture(["run", "test:fast"]);
	return { fastTierSeconds: Math.round(ms / MS_PER_SECOND) };
};

export const measurePerf = async (): Promise<SlowMetrics> =>
	parsePerfOutput((await capture(["run", "perf"])).stdout);
