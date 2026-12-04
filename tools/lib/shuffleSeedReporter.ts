import type { Reporter, TestRunEndReason, Vitest } from "vitest/node";

const replayMessage = (seed: number) =>
	`Test order seed ${seed}. A failure that passes alone may depend on the order of files or tests, so replay this order with pnpm test:fast --sequence.seed=${seed}`;

// The banner prints the seed above thousands of lines of output, so a failed run repeats it under the failures, where the person reading them looks
export default class ShuffleSeedReporter implements Reporter {
	private vitest: Vitest | undefined;

	onInit(vitest: Vitest) {
		this.vitest = vitest;
	}

	onTestRunEnd(_modules: unknown, _errors: unknown, reason: TestRunEndReason) {
		const seed = this.vitest?.getSeed();
		if (reason === "failed" && seed !== null && seed !== undefined) {
			console.error(`\n${replayMessage(seed)}`);
		}
	}
}
