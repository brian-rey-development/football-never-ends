import path from "node:path";
import type { Reporter, TestModule } from "vitest/node";

export const SLOW_TEST_LIMIT_MS = 10_000;
const MS_PER_SECOND = 1000;

// The golden test is the guard every edit runs, so it stays in the fast tier even when a loaded machine pushes it past the limit
const ALWAYS_FAST = new Set(["src/test/golden.test.ts"]);

export type FileTime = { file: string; ms: number };

export const slowFiles = (times: readonly FileTime[], limitMs: number) =>
	times
		.filter(({ file, ms }) => ms > limitMs && !ALWAYS_FAST.has(file))
		.toSorted((a, b) => b.ms - a.ms);

export const slowFileMessage = ({ file, ms }: FileTime, limitMs: number) =>
	`${file} took ${(ms / MS_PER_SECOND).toFixed(1)} s, over the ${limitMs / MS_PER_SECOND} s limit of the fast tier. Rename it to ${file.replace(/\.test\.(ts|tsx)$/, ".sim.test.$1")} or make it faster.`;

// A file's wall time is its import time plus the time of its tests and hooks, which is what a worker spends on it
const wallTime = (testModule: TestModule) => {
	const { collectDuration, duration } = testModule.diagnostic();
	return collectDuration + duration;
};

// Fails the fast tier when a file is slow, so the files that would stall the edit and run loop move to *.sim.test.ts
export default class SlowTestReporter implements Reporter {
	private readonly times: FileTime[] = [];

	onTestModuleEnd(testModule: TestModule) {
		this.times.push({
			file: path.relative(process.cwd(), testModule.moduleId),
			ms: wallTime(testModule),
		});
	}

	onTestRunEnd() {
		const slow = slowFiles(this.times, SLOW_TEST_LIMIT_MS);
		for (const entry of slow) {
			console.error(
				`\nSlow test file: ${slowFileMessage(entry, SLOW_TEST_LIMIT_MS)}`,
			);
		}
		if (slow.length > 0) {
			process.exitCode = 1;
		}
	}
}
