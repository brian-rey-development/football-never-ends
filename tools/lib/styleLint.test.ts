import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");
const ALLOWLIST_FILE = "tools/style-allowlist.json";
const SCAN_ROOTS = ["packages/ui/src", "public/css", "src"];
const SKIPPED_DIRS = new Set(["node_modules", "build", "dist"]);
const TOKENS_FILE = "packages/ui/src/tokens.scss";
const MAX_RADIUS_PX = 6;
const ALLOWED_PX = new Set([0, 1, 2]);

const BLOCK_COMMENT = /\/\*[\S\s]*?\*\//g;
const LINE_COMMENT = /(?<!["'(:])\/\/.*$/gm;
const IMPORTANT = /\s*!important/g;

const stripComments = (css: string) =>
	css.replace(BLOCK_COMMENT, "").replace(LINE_COMMENT, "");

const declarations = (css: string, property: RegExp) =>
	[
		...css.matchAll(
			new RegExp(
				String.raw`(?<![\w-])(?:${property.source})\s*:\s*([^;{}]+)`,
				"g",
			),
		),
	].map((match) => (match[1] ?? "").replace(IMPORTANT, "").trim());

const countMatches = (css: string, pattern: RegExp) =>
	[...css.matchAll(pattern)].length;

const RADIUS_VALUE = /^(var\(--radius-(sm|md|lg)\)|0|50%)$/;
const RADIUS_PROPERTY = /border(?:(?:-[a-z]+){2})?-radius/;

const radius = (css: string) =>
	declarations(css, RADIUS_PROPERTY).filter((value) =>
		value.split(/[\s/]+/).some((part) => !RADIUS_VALUE.test(part)),
	).length;

const gradient = (css: string) => countMatches(css, /gradient\(/g);

const HEX_COLOR =
	/(?<![\w#&-])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/gi;
const FUNCTION_COLOR = /(?<![\w-])(?:rgba?|hsla?)\(/g;

const color = (css: string) =>
	countMatches(css, HEX_COLOR) + countMatches(css, FUNCTION_COLOR);

const FONT_SIZE_VALUE =
	/^(var\(--text-[\da-z]+\)|inherit|100%|1em|calc\(.*var\(--text-.*\))$/;

const fontSize = (css: string) =>
	declarations(css, /font-size/).filter((value) => !FONT_SIZE_VALUE.test(value))
		.length;

const SPACING_PROPERTY =
	/(?:margin|padding)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|(?:row-|column-)?gap/;
const PX_NUMBER = /(\d*\.?\d+)px/g;

const spacing = (css: string) =>
	declarations(css, SPACING_PROPERTY)
		.flatMap((value) => [...value.matchAll(PX_NUMBER)])
		.filter((match) => !ALLOWED_PX.has(Number(match[1]))).length;

const deprecatedText = (css: string) =>
	countMatches(css, /var\(\s*--text-(?:lg|2xl|5xl|7xl)(?![\w-])/g);

const CHECKS: Record<string, (css: string) => number> = {
	gradient,
	radius,
	color,
	fontSize,
	spacing,
	deprecatedText,
};

const exemptFromColor = (file: string) => file === TOKENS_FILE;

const largestRadiusPx = (tokens: string) =>
	Math.max(
		...[...tokens.matchAll(/--radius-[\da-z]+\s*:\s*(\d*\.?\d+)px/g)].map(
			(match) => Number(match[1]),
		),
	);

const scssFiles = (dir: string): string[] =>
	readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap(
		(entry) => {
			const relative = `${dir}/${entry.name}`;
			if (entry.isDirectory()) {
				return SKIPPED_DIRS.has(entry.name) ? [] : scssFiles(relative);
			}
			return entry.name.endsWith(".scss") ? [relative] : [];
		},
	);

const RULE_BLOCK = /([^{}]+)\{([^{}]*)\}/g;
const PRIMARY_SELECTOR = /btn-primary|splitbutton/;

// The primary action has one fixed colour, --primary, so a primary rule that reads the team accent brings back a red Sign on one page and a navy one on the next
const primaryOnAccent = (css: string) =>
	[...css.matchAll(RULE_BLOCK)].filter(
		([, selector = "", body = ""]) =>
			PRIMARY_SELECTOR.test(selector) && body.includes("--accent"),
	).length;

type Counts = Record<string, number>;
type Allowlist = Record<string, Counts>;

const SOURCES: ReadonlyMap<string, string> = new Map(
	SCAN_ROOTS.flatMap(scssFiles).map((file) => [
		file,
		stripComments(readFileSync(path.join(ROOT, file), "utf8")),
	]),
);

const scan = (): Allowlist =>
	Object.fromEntries(
		Object.entries(CHECKS).map(([name, count]) => [
			name,
			Object.fromEntries(
				[...SOURCES]
					.filter(([file]) => name !== "color" || !exemptFromColor(file))
					.map(([file, css]) => [file, count(css)] as const)
					.filter(([, total]) => total > 0),
			),
		]),
	);

const readAllowlist = (): Allowlist =>
	JSON.parse(readFileSync(path.join(ROOT, ALLOWLIST_FILE), "utf8"));

const sizes = (allowlist: Allowlist) =>
	Object.keys(CHECKS)
		.map((name) => {
			const counts = Object.values(allowlist[name] ?? {});
			return `${name}: ${counts.length} files, ${counts.reduce((a, b) => a + b, 0)} uses`;
		})
		.join("; ");

const differences = (
	found: Allowlist,
	allowed: Allowlist,
	wrong: (actual: number, listed: number) => boolean,
) =>
	Object.keys(CHECKS).flatMap((name) => {
		const now = found[name] ?? {};
		const listed = allowed[name] ?? {};
		return [...new Set([...Object.keys(now), ...Object.keys(listed)])]
			.sort()
			.filter((file) => wrong(now[file] ?? 0, listed[file] ?? 0))
			.map(
				(file) =>
					`[${name}] ${file} has ${now[file] ?? 0}, allowlist ${listed[file] ?? 0}`,
			);
	});

describe("style checks", () => {
	test("comments are ignored", () => {
		const css =
			"/* a { color: #fff } */\n// rgba(0,0,0,1)\na { b: url(http://x.test/a.png); c: #000 }";
		expect(color(stripComments(css))).toBe(1);
	});

	test("radius accepts tokens, 0 and 50% only", () => {
		expect(
			radius("a { border-radius: var(--radius-md) 0 50% var(--radius-lg) }"),
		).toBe(0);
		expect(radius("a { border-top-left-radius: 3px }")).toBe(1);
		expect(radius("a { border-radius: 999px !important }")).toBe(1);
	});

	test("colors, gradients and deprecated steps are counted", () => {
		expect(
			color("a { b: #fff; c: rgba(0, 0, 0, .5); d: hsl(1, 2%, 3%) }"),
		).toBe(3);
		expect(color("#header a { margin: 0 }")).toBe(0);
		expect(gradient("a { b: linear-gradient(red, blue) }")).toBe(1);
		expect(
			deprecatedText("a { font-size: var(--text-lg); b: var(--text-xl) }"),
		).toBe(1);
	});

	test("font sizes must come from a text token", () => {
		const ok =
			"a { font-size: var(--text-sm); b: 1 } c { font-size: calc(var(--text-sm) * 1.2) } d { font-size: inherit }";
		expect(fontSize(ok)).toBe(0);
		expect(fontSize("a { font-size: 14px } b { font-size: 0.8rem }")).toBe(2);
	});

	test("a primary rule that reads the team accent is found", () => {
		expect(
			primaryOnAccent(
				".ds-btn-primary { background: var(--primary) } .ds-splitbutton-main:hover { color: var(--accent) } .ds-link { color: var(--accent) }",
			),
		).toBe(1);
	});

	test("spacing allows 0, 1px and 2px", () => {
		expect(
			spacing(
				"a { margin: 0 1px 2px; gap: var(--space-2); scroll-margin-top: 9px }",
			),
		).toBe(0);
		expect(
			spacing("a { padding: 0 12px; row-gap: 3px; margin-top: -4px }"),
		).toBe(3);
	});
});

describe("style lint", () => {
	test("the largest radius token is at most 6px", () => {
		const tokens = readFileSync(path.join(ROOT, TOKENS_FILE), "utf8");
		expect(largestRadiusPx(tokens)).toBeLessThanOrEqual(MAX_RADIUS_PX);
	});

	test("no primary action takes the team accent", () => {
		expect(
			[...SOURCES]
				.filter(([, css]) => primaryOnAccent(css) > 0)
				.map(([file]) => file),
		).toStrictEqual([]);
	});

	test("no stylesheet breaks a rule more than the allowlist lists", () => {
		const allowed = readAllowlist();
		expect(
			differences(scan(), allowed, (actual, listed) => actual > listed),
			`Fix the new uses. ${ALLOWLIST_FILE} holds ${sizes(allowed)}. It never grows.`,
		).toStrictEqual([]);
	});

	test("the allowlist lists nothing the stylesheets have already fixed", () => {
		const allowed = readAllowlist();
		const found = scan();
		expect(
			differences(found, allowed, (actual, listed) => actual < listed),
			`Lower these counts, or remove the file at 0, in ${ALLOWLIST_FILE}. It holds ${sizes(allowed)} and the stylesheets now have ${sizes(found)}.`,
		).toStrictEqual([]);
	});
});
