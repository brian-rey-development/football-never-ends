import {
	configDefaults,
	defineConfig,
	type TestProjectInlineConfiguration,
} from "vitest/config";
import type { ProjectConfig } from "vitest/node";
import { playwright } from "@vitest/browser-playwright";
import { jsonUrlsDefine } from "./tools/lib/jsonUrls.ts";
import SlowTestReporter from "./tools/lib/slowTestReporter.ts";
import ShuffleSeedReporter from "./tools/lib/shuffleSeedReporter.ts";
import ShuffledSequencer from "./tools/lib/shuffledSequencer.ts";
import { serveGenJson } from "./tools/lib/serveGenJson.ts";

// Tests that create leagues, play hundreds of games or draw thousands of estimates are named *.sim.test.ts, which takes about 80 percent of the suite's time between twenty-five files. TEST_TIER=fast leaves them out for the loop of editing and running tests, TEST_TIER=sim runs only them, and with neither everything runs as before. Give a file this suffix once it takes more than about ten seconds.
const SIM_TESTS = "**/*.sim.test.ts";
const tier = process.env.TEST_TIER;
if (tier !== undefined && tier !== "fast" && tier !== "sim") {
	throw new Error(`TEST_TIER must be fast or sim, got "${tier}"`);
}
// Over ten seconds a file stops being fast, so slowTestReporter fails the fast tier and names it
const tierReporters =
	tier === "fast"
		? ["default", new SlowTestReporter(), new ShuffleSeedReporter()]
		: ["default"];
// Files share a worker (isolate: false), so a file that leaves state behind breaks only the files that happen to run after it. The fast tier runs files and the tests inside them in a new random order each time, so such a leak fails within a few runs instead of waiting for a new machine or a cold cache to change the order, and --sequence.seed=n replays the order a failed run printed
const tierSequence =
	tier === "fast"
		? { shuffle: { files: true, tests: true }, sequencer: ShuffledSequencer }
		: {};
const tierExclude = tier === "fast" ? [SIM_TESTS] : [];
// Several sessions often test at once on this machine, so the defaults stay low enough not to saturate it. A tier holds fewer files, so it can spread a little wider. TEST_WORKERS overrides both when the machine is free
const TIER_WORKERS = 6;
const DEFAULT_WORKERS = 2;
const workersOverride = Number(process.env.TEST_WORKERS) || undefined;

const APP_SETUP = [
	"./src/test/setup.ts",
	"./src/worker/index.ts",
	"./src/test/isolation.ts",
];
// Packages never import the app, so their tests skip the browser shims and the worker import, which every other test loads
const PURE_SETUP = ["./src/test/isolatePure.ts"];
const PURE_DIRS = ["packages/**"];

const makeProject = (
	environment: "node" | "pure" | "browser",
	projectConfig: ProjectConfig,
): TestProjectInlineConfiguration => {
	return {
		define: {
			__NODE_ENV: JSON.stringify("test"),
			...jsonUrlsDefine(),
		},
		plugins: environment === "browser" ? [serveGenJson()] : [],
		test: {
			...projectConfig,
			...(environment === "node" || environment === "pure"
				? { setupFiles: environment === "node" ? APP_SETUP : PURE_SETUP }
				: {
						setupFiles: ["./src/test/setup-e2e.ts"],
						browser: {
							enabled: true,
							headless: true,
							provider: playwright(),
							instances: [
								{ browser: "chromium" },
								// firefox and webkit have been flaky lately...
								// { browser: "firefox" },
								// { browser: "webkit" },
							],
							screenshotFailures: false,
						},
					}),
		},
	};
};

const benchmark = {
	include: ["**/*.bench.browser.?(c|m)[jt]s?(x)"],
};

export default defineConfig({
	test: {
		reporters: tierReporters,
		sequence: tierSequence,
		fsModuleCache: true,
		isolate: false,
		maxWorkers:
			workersOverride ?? (tier === undefined ? DEFAULT_WORKERS : TIER_WORKERS),
		projects: [
			makeProject("node", {
				name: "football",
				include: tier === "sim" ? [SIM_TESTS] : ["**/*.test.ts"],
				exclude: [...configDefaults.exclude, ...tierExclude, ...PURE_DIRS],
			}),
			makeProject("pure", {
				name: "packages",
				include: PURE_DIRS.map(
					(dir) => `${dir}/*${tier === "sim" ? ".sim" : ""}.test.ts`,
				),
				exclude: [...configDefaults.exclude, ...tierExclude],
			}),
			makeProject("browser", {
				name: "browser",
				include: ["**/*.test.browser.ts", "**/*.test.browser.tsx"],
				benchmark,
			}),
		],
	},
});
