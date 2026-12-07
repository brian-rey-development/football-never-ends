import { readFileSync } from "node:fs";
import path from "node:path";
import { ESLint } from "eslint";
import { describe, expect, test } from "vitest";
import { DESIGN_RULES } from "./designLintRules.js";
import { designScanConfig } from "./designScanConfig.js";

const ROOT = path.resolve(import.meta.dirname, "../..");
const ALLOWLIST_FILE = "tools/design-allowlist.json";
const RULE_PREFIX = "fne-design/";

type Counts = Record<string, number>;
type Allowlist = Record<string, Counts>;

const readAllowlist = (): Allowlist =>
	JSON.parse(readFileSync(path.join(ROOT, ALLOWLIST_FILE), "utf8"));

const scan = async (): Promise<Allowlist> => {
	const eslint = new ESLint({
		cwd: ROOT,
		overrideConfigFile: true,
		overrideConfig: designScanConfig(ROOT),
	});
	const results = await eslint.lintFiles(["src/ui/**/*.tsx"]);
	const found: Allowlist = Object.fromEntries(
		DESIGN_RULES.map((rule) => [rule, {}]),
	);
	for (const result of results) {
		const file = path.relative(ROOT, result.filePath).split(path.sep).join("/");
		for (const message of result.messages) {
			const rule = (message.ruleId ?? "").replace(RULE_PREFIX, "");
			const counts = found[rule];
			if (counts) {
				counts[file] = (counts[file] ?? 0) + 1;
			}
		}
	}
	return found;
};

const sizes = (allowlist: Allowlist) =>
	DESIGN_RULES.map((rule) => {
		const counts = Object.values(allowlist[rule] ?? {});
		return `${rule}: ${counts.length} files, ${counts.reduce((a, b) => a + b, 0)} violations`;
	}).join("; ");

const problems = (
	rule: string,
	found: Counts,
	allowed: Counts,
	check: (file: string, actual: number, listed: number) => string | undefined,
) =>
	[...new Set([...Object.keys(found), ...Object.keys(allowed)])]
		.sort()
		.flatMap((file) => {
			const problem = check(file, found[file] ?? 0, allowed[file] ?? 0);
			return problem ? [`[${rule}] ${problem}`] : [];
		});

const grew = (file: string, actual: number, listed: number) =>
	actual > listed
		? `${file} has ${actual} violations, allowlist has ${listed}`
		: undefined;

const shrank = (file: string, actual: number, listed: number) =>
	actual < listed
		? `${file} has ${actual} violations, allowlist still lists ${listed}`
		: undefined;

const failures = (found: Allowlist, allowed: Allowlist, check: typeof grew) =>
	DESIGN_RULES.flatMap((rule) =>
		problems(rule, found[rule] ?? {}, allowed[rule] ?? {}, check),
	);

describe("design allowlist", () => {
	test("no file breaks a design rule more than the allowlist lists", async () => {
		const allowed = readAllowlist();
		const found = await scan();
		expect(
			failures(found, allowed, grew),
			`Fix the new violations. ${ALLOWLIST_FILE} holds ${sizes(allowed)}. It never grows.`,
		).toStrictEqual([]);
	});

	test("the allowlist lists nothing the code has already fixed", async () => {
		const allowed = readAllowlist();
		const found = await scan();
		expect(
			failures(found, allowed, shrank),
			`Lower these counts, or remove the file when it reaches 0, in ${ALLOWLIST_FILE}. It holds ${sizes(allowed)} and the code now has ${sizes(found)}.`,
		).toStrictEqual([]);
	});
});
