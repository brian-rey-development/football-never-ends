import { Linter } from "eslint";
import { describe, expect, test } from "vitest";
import { checkAllowlist, screenPlugin } from "./screenLintRules.js";

const ROOT = "/repo";
const VIEW = "src/ui/views/Roster/index.jsx";
const COMPONENT = "src/ui/components/Cells.jsx";
const ART = "src/ui/views/LiveGame/Field.jsx";

type Lists = Partial<
	Record<
		"svgArt" | "bootstrap" | "dataTable" | "titleBar" | "className",
		string[]
	>
>;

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
					"fne/screen-pattern": [
						"error",
						{
							root: ROOT,
							svgArt: [],
							bootstrap: [],
							dataTable: [],
							titleBar: [],
							className: [],
							...lists,
						},
					],
				},
			},
			`${ROOT}/${file}`,
		)
		.map((m) => m.message);

describe("screen pattern rule", () => {
	test.each([
		["react-bootstrap", 'import { Modal } from "react-bootstrap";'],
		["a react-bootstrap subpath", 'import Modal from "react-bootstrap/Modal";'],
		[
			"the old DataTable",
			'import { DataTable } from "../../components/DataTable/index.tsx";',
		],
		[
			"a DataTable helper",
			'import { useSelectedRows } from "../components/DataTable/useBulkSelectRows.ts";',
		],
		["useTitleBar", 'import useTitleBar from "../../hooks/useTitleBar.tsx";'],
		["a class name", '<div className="d-flex" />;'],
		["a class name in a props object", 'const p = { className: "btn" };'],
	])("flags %s in a view", (_, source) => {
		const found = messages(VIEW, source);
		expect(found).toHaveLength(1);
		expect(found[0]).toContain("See Screens in ARCHITECTURE.md");
	});

	test("bans the old imports outside views too, but leaves class names alone there", () => {
		const source = [
			'import { Modal } from "react-bootstrap";',
			'const a = <div className="d-flex" />;',
		].join("\n");
		const [only, ...rest] = messages(COMPONENT, source);
		expect(only).toContain("react-bootstrap");
		expect(rest).toStrictEqual([]);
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

	test("a listed file may break its rule, and fails once it no longer does", () => {
		const source = '<div className="d-flex" />;';
		expect(messages(VIEW, source, { className: [VIEW] })).toStrictEqual([]);
		const [clean] = messages(VIEW, "const a = 1;", { className: [VIEW] });
		expect(clean).toContain('Remove it from "className"');
	});

	test("listed SVG art with no drawing left fails", () => {
		const [clean] = messages(ART, "const a = 1;", { svgArt: [ART] });
		expect(clean).toContain('Remove it from "svgArt"');
	});
});

describe("allowlist file check", () => {
	const lists = {
		svgArt: [],
		bootstrap: [],
		dataTable: [],
		titleBar: [],
		className: [],
	};

	test("a missing file fails", () => {
		expect(() =>
			checkAllowlist({ ...lists, className: ["src/nope.tsx"] }, ROOT),
		).toThrow("does not exist");
	});

	test("an unsorted list fails", () => {
		expect(() =>
			checkAllowlist(
				{ ...lists, titleBar: ["package.json", "eslint.config.js"] },
				".",
			),
		).toThrow("sorted");
	});

	test("an empty allowlist passes", () => {
		expect(checkAllowlist(lists, ROOT)).toBe(lists);
	});
});
