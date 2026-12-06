// Lints src/ui with the design rules and an empty allowlist, so designAllowlist.test.ts can count what each file really breaks. The parser comes from the same config the repo lints with. Plain JS because @nkzw/eslint-config has no types.
import nkzw from "@nkzw/eslint-config";
import { DESIGN_RULES, designPlugin } from "./designLintRules.js";

const parser = nkzw.find((row) => row.languageOptions?.parser)?.languageOptions
	.parser;
if (parser === undefined) {
	throw new Error("@nkzw/eslint-config no longer sets a parser");
}

/** @returns {import("eslint").Linter.Config[]} */
export const designScanConfig = (root) => [
	{
		files: ["src/ui/**/*.tsx"],
		ignores: ["**/*.test.{ts,tsx}", "**/*.test.browser.{ts,tsx}"],
		languageOptions: { parser, sourceType: "module" },
		plugins: { "fne-design": designPlugin },
		rules: Object.fromEntries(
			DESIGN_RULES.map((rule) => [
				`fne-design/${rule}`,
				["error", { root, allowed: {} }],
			]),
		),
	},
];
