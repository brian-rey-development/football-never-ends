import { Linter } from "eslint";
import { describe, expect, test } from "vitest";
import { inlineCopy } from "./copyLintRules.js";

const linter = new Linter();
const flagged = (source: string) =>
	linter.verify(source, {
		languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
		rules: { "no-restricted-syntax": ["error", ...inlineCopy] },
	}).length;

describe("inline copy rules", () => {
	test.each([
		["text between tags", "<div>Cancel</div>"],
		["text in a fragment", "<>Cancel</>"],
		["a string child", '<div>{"Cancel"}</div>'],
		["a string in a ternary child", '<div>{a ? "Yes" : "No"}</div>'],
		["words in a template child", "<div>{`${n} players`}</div>"],
		["a title prop", '<div title="Dismiss" />'],
		["a placeholder in braces", '<input placeholder={"Search"} />'],
		["a label property", 'const column = { label: "Player" };'],
	])("flags %s", (_, source) => {
		expect(flagged(source)).toBeGreaterThan(0);
	});

	test.each([
		["numbers and symbols", "<div>{n} / 12 %</div>"],
		["code text", "<code>PerGame</code>"],
		["a class name", '<div className="btn btn-primary" />'],
		["a catalog read", "<div>{copy.buttons.cancel}</div>"],
		["an expression only", "<div>{count + 1}</div>"],
	])("leaves %s alone", (_, source) => {
		expect(flagged(source)).toBe(0);
	});
});
