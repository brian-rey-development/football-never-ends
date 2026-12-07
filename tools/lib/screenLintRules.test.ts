import { Linter } from "eslint";
import { describe, expect, test } from "vitest";
import { checkAllowlist, screenPlugin } from "./screenLintRules.js";

const ROOT = "/repo";
const VIEW = "src/ui/views/Roster/index.jsx";
const COMPONENT = "src/ui/components/Cells.jsx";
const ART = "src/ui/views/LiveGame/Field.jsx";

type Lists = { svgArt?: string[] };

const linter = new Linter({ cwd: ROOT });
const messages = (file: string, source: string, lists: Lists = {}) =>
	linter
		.verify(
			source,
			{
				files: ["**/*.jsx"],
				languageOptions: {
					sourceType: "module",
					parserOptions: { ecmaFeatures: { jsx: true } },
				},
				plugins: { fne: screenPlugin },
				rules: {
					"fne/screen-pattern": ["error", { root: ROOT, svgArt: [], ...lists }],
				},
			},
			`${ROOT}/${file}`,
		)
		.map((m) => m.message);

describe("screen pattern rule", () => {
	test.each([
		["a class name", '<div className="d-flex" />;'],
		["a class name on a component", '<Text className="muted" />;'],
		["a class name in a props object", 'const p = { className: "btn" };'],
	])("flags %s in a view", (_, source) => {
		const found = messages(VIEW, source);
		expect(found).toHaveLength(1);
		expect(found[0]).toContain("See Screens in ARCHITECTURE.md");
	});

	test("leaves class names alone outside views", () => {
		expect(messages(COMPONENT, '<div className="d-flex" />;')).toStrictEqual(
			[],
		);
	});

	test("leaves the pattern alone", () => {
		const source = [
			'import { PageHeader, Panel, Table } from "@fne/ui";',
			"const Screen = () => <PageHeader title={copy.x.title} />;",
		].join("\n");
		expect(messages(VIEW, source)).toStrictEqual([]);
	});

	test("SVG art keeps classes on its drawing but not on its HTML", () => {
		const svg = '<svg><path className="turf" /></svg>;';
		const lists = { svgArt: [ART] };
		expect(messages(ART, svg, lists)).toStrictEqual([]);
		expect(
			messages(ART, `${svg}\n<div className="box" />;`, lists),
		).toHaveLength(1);
		expect(messages(VIEW, svg)).toHaveLength(1);
	});

	test("listed SVG art with no drawing left fails", () => {
		const [clean] = messages(ART, "const a = 1;", { svgArt: [ART] });
		expect(clean).toContain('Remove it from "svgArt"');
	});
});

describe("allowlist file check", () => {
	test("a missing file fails", () => {
		expect(() => checkAllowlist({ svgArt: ["src/nope.tsx"] }, ROOT)).toThrow(
			"does not exist",
		);
	});

	test("an unsorted list fails", () => {
		expect(() =>
			checkAllowlist({ svgArt: ["package.json", "eslint.config.js"] }, "."),
		).toThrow("sorted");
	});

	test("any key other than svgArt fails", () => {
		expect(() => checkAllowlist({ svgArt: [], className: [] }, ROOT)).toThrow(
			'"className" is not allowed',
		);
	});

	test("an empty list passes", () => {
		const lists = { svgArt: [] };
		expect(checkAllowlist(lists, ROOT)).toBe(lists);
	});
});
