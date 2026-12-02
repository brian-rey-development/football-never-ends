import { assert, describe, test } from "vitest";
import { analyzeSource } from "./analyze.ts";
import { isProduction } from "./files.ts";
import { parsePerfOutput } from "./slow.ts";

const body = (lines: number) => "\n".repeat(lines);

describe("analyzeSource", () => {
	test("counts any in types but not the word in strings", () => {
		const stats = analyzeSource(
			"a.ts",
			'const x: any = "any"; type T = any[];\n',
		);
		assert.strictEqual(stats.anyTypes, 2);
	});

	test("counts as unknown as casts, with or without parentheses", () => {
		const stats = analyzeSource(
			"a.ts",
			"const a = b as unknown as C;\nconst d = (e as unknown) as F;\nconst g = h as I;\n",
		);
		assert.strictEqual(stats.unknownCasts, 2);
	});

	test("counts suppression and disable comments only inside comments", () => {
		const stats = analyzeSource(
			"a.ts",
			"// @ts-expect-error nope\n/* eslint-disable foo */\n// eslint-disable-next-line bar\nconst s = 'eslint-disable';\n",
		);
		assert.strictEqual(stats.tsSuppressions, 1);
		assert.strictEqual(stats.eslintDisables, 2);
	});

	test("sizes functions of every kind and counts the ones over 20 and 50 lines", () => {
		const long = `function a() {${body(25)}}`;
		const huge = `const b = () => {${body(55)}};`;
		const small = "const c = () => 1;";
		const stats = analyzeSource("a.ts", [long, huge, small].join("\n"));
		assert.strictEqual(stats.longFunctions, 2);
		assert.strictEqual(stats.hugeFunctions, 1);
	});

	test("counts methods and function expressions", () => {
		const source = `class A { m() {${body(22)}} }\nconst f = function () {${body(22)}};`;
		assert.strictEqual(analyzeSource("a.ts", source).longFunctions, 2);
	});

	test("counts lines without the trailing newline", () => {
		assert.strictEqual(analyzeSource("a.ts", "a;\nb;\n").lines, 2);
		assert.strictEqual(analyzeSource("a.ts", "a;\nb;").lines, 2);
	});
});

describe("isProduction", () => {
	test("keeps code and drops tests, test kits, generated files and data tables", () => {
		assert.isTrue(isProduction("src/worker/core/draft/index.ts"));
		assert.isTrue(isProduction("tools/names.js"));
		assert.isFalse(isProduction("src/worker/core/draft/index.test.ts"));
		assert.isFalse(isProduction("src/test/harness/stats.ts"));
		assert.isFalse(isProduction("src/worker/core/trade/testHelpers.ts"));
		assert.isFalse(
			isProduction("packages/football/src/generated/matchModel.ts"),
		);
		assert.isFalse(isProduction("src/common/teamInfos.ts"));
		assert.isFalse(isProduction("analysis/calibration-football/a.ts"));
		assert.isFalse(isProduction("src/ui/styles/a.scss"));
	});
});

describe("parsePerfOutput", () => {
	test("reads sim time and bundle size from the perf summary after other output", () => {
		const summary = JSON.stringify({
			sim: { wallMsMedian: 4000, cpuMsMedian: 3500 },
			bundle: { jsGzip: 900, css: [{ gzip: 40 }, { gzip: 2 }] },
		});
		const stdout = `sim run 1/3 wall=1ms\nperf ${summary}\n`;
		assert.deepStrictEqual(parsePerfOutput(stdout), {
			simWallMs: 4000,
			simCpuMs: 3500,
			bundleJsGzipBytes: 900,
			bundleCssGzipBytes: 42,
		});
	});

	test("fails when the output has no summary", () => {
		assert.throws(() => parsePerfOutput("nothing"), "no perf summary");
	});
});
