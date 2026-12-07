import { Linter } from "eslint";
import { describe, expect, test } from "vitest";
import { checkDesignAllowlist, designPlugin } from "./designLintRules.js";

const ROOT = "/repo";
const ENTRY = "src/ui/views/Roster/index.tsx";
const PART = "src/ui/views/Roster/Table.tsx";

const linter = new Linter({ cwd: ROOT });
const messages = (
	rule: string,
	file: string,
	source: string,
	allowed: Record<string, number> = {},
) =>
	linter
		.verify(
			source,
			{
				files: ["**/*.tsx"],
				languageOptions: {
					sourceType: "module",
					parserOptions: { ecmaFeatures: { jsx: true } },
				},
				plugins: { "fne-design": designPlugin },
				rules: { [`fne-design/${rule}`]: ["error", { root: ROOT, allowed }] },
			},
			`${ROOT}/${file}`,
		)
		.map((m) => m.message);

describe("one-archetype", () => {
	test("an entry file renders exactly one layout", () => {
		expect(messages("one-archetype", ENTRY, "<OverviewLayout />;")).toEqual([]);
		expect(messages("one-archetype", ENTRY, "<div />;")).toHaveLength(1);
		const two = "<><OverviewLayout /><ExplorerLayout /></>;";
		expect(messages("one-archetype", ENTRY, two)).toHaveLength(1);
	});

	test("a part file may render one layout but not two", () => {
		expect(messages("one-archetype", PART, "<div />;")).toEqual([]);
		const two = "<><ProfileLayout /><AnalyticsLayout /></>;";
		expect(messages("one-archetype", PART, two)).toHaveLength(1);
	});
});

describe("no-nested-panel", () => {
	test("flags a panel inside a panel or a workspace pane", () => {
		const nested = "<Panel title='a'><div><Panel title='b' /></div></Panel>;";
		expect(messages("no-nested-panel", PART, nested)).toHaveLength(1);
		const pane =
			"<WorkspacePane title='a'><Panel title='b' /></WorkspacePane>;";
		expect(messages("no-nested-panel", PART, pane)).toHaveLength(1);
	});

	test("leaves sibling panels alone", () => {
		const siblings = "<><Panel title='a' /><Panel title='b' /></>;";
		expect(messages("no-nested-panel", PART, siblings)).toEqual([]);
	});
});

describe("disabled-needs-reason", () => {
	test("flags a native button, an IconButton and a TextButton that are disabled", () => {
		for (const tag of ["button", "IconButton", "TextButton"]) {
			const source = `<${tag} disabled={off} />;`;
			expect(messages("disabled-needs-reason", PART, source)).toHaveLength(1);
		}
	});

	test("leaves enabled buttons and Button alone", () => {
		const source = "<><button /><Button disabled reason='x' /></>;";
		expect(messages("disabled-needs-reason", PART, source)).toEqual([]);
	});
});

describe("quiet-row-action", () => {
	test("flags a primary inside a column cell", () => {
		const source =
			"const c = [{ cell: (l) => <ButtonLink variant='primary' /> }];";
		expect(messages("quiet-row-action", PART, source)).toHaveLength(1);
	});

	test("flags any primary in a columns file", () => {
		const source = "const Play = () => <Button variant='primary' />;";
		const file = "src/ui/views/Dashboard/columns.tsx";
		expect(messages("quiet-row-action", file, source)).toHaveLength(1);
	});

	test("leaves a quiet row action and a page primary alone", () => {
		const source =
			"<><Button variant='primary' />{[{ cell: () => <Button variant='quiet' /> }]}</>;";
		expect(messages("quiet-row-action", PART, source)).toEqual([]);
	});
});

describe("allowlist counts", () => {
	const source = "<><button disabled /><button disabled /></>;";

	test("a listed file may break the rule up to its count", () => {
		const listed = { [PART]: 2 };
		expect(messages("disabled-needs-reason", PART, source, listed)).toEqual([]);
	});

	test("a file over its count fails, and so does one under it", () => {
		const over = messages("disabled-needs-reason", PART, source, { [PART]: 1 });
		expect(over).toHaveLength(2);
		const under = messages("disabled-needs-reason", PART, "<div />;", {
			[PART]: 1,
		});
		expect(under[0]).toContain("so the list only shrinks");
	});

	test("a missing file or an unsorted list fails to load", () => {
		const base = {
			"one-archetype": {},
			"no-nested-panel": {},
			"disabled-needs-reason": {},
		};
		expect(() =>
			checkDesignAllowlist(
				{ ...base, "no-nested-panel": { "src/nope.tsx": 1 } },
				ROOT,
			),
		).toThrow("does not exist");
		expect(() =>
			checkDesignAllowlist(
				{
					...base,
					"no-nested-panel": { "package.json": 1, "eslint.config.js": 1 },
				},
				".",
			),
		).toThrow("sorted");
	});
});
