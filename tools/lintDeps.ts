import { readFileSync } from "node:fs";
import { cruise, type IViolation } from "dependency-cruiser";
import extractDepcruiseOptions from "dependency-cruiser/config-utl/extract-depcruise-options";

const CONFIG = "./.dependency-cruiser.cjs";
const BASELINE = new URL("./lintDeps.baseline.json", import.meta.url);
const ROOTS = ["packages", "src"];

const isError = (violation: IViolation) => violation.rule.severity === "error";
const isWarning = (violation: IViolation) => violation.rule.severity === "warn";

const baselines: Record<string, number> = JSON.parse(
	readFileSync(BASELINE, "utf8"),
);

const describeError = (violation: IViolation) => {
	const cycle = violation.cycle?.map((step) => step.name).join(" → ");
	const path = cycle
		? `${violation.from} → ${cycle}`
		: `${violation.from} → ${violation.to}`;
	return `  error ${violation.rule.name}: ${path}`;
};

type RuleCount = { rule: string; count: number; modules: number };

const countByRule = (violations: IViolation[]): RuleCount[] =>
	[...Map.groupBy(violations, (violation) => violation.rule.name)].map(
		([rule, ruleViolations]) => ({
			rule,
			count: ruleViolations.length,
			modules: new Set(ruleViolations.map((violation) => violation.from)).size,
		}),
	);

const exceedsBaseline = ({ rule, count }: RuleCount) =>
	count > (baselines[rule] ?? 0);

const describeWarning = (entry: RuleCount) => {
	const baseline = baselines[entry.rule] ?? 0;
	const status = exceedsBaseline(entry)
		? `x over the baseline of ${baseline}`
		: `‼ within the baseline of ${baseline}`;
	return `${status}, ${entry.rule}: ${entry.count} violations in ${entry.modules} modules`;
};

const options = await extractDepcruiseOptions(CONFIG);
const { output } = await cruise(ROOTS, options);
if (typeof output === "string") {
	throw new Error("dependency-cruiser returned a report instead of a result");
}

const errors = output.summary.violations.filter(isError);
const warnings = countByRule(output.summary.violations.filter(isWarning));
const overBaseline = warnings.filter(exceedsBaseline);
for (const line of [
	...errors.map(describeError),
	...warnings.map(describeWarning),
]) {
	console.log(line);
}
const failed = errors.length > 0 || overBaseline.length > 0;
console.log(
	`${failed ? "x" : "✔"} ${errors.length} dependency errors, ${overBaseline.length} rules over baseline. ${output.summary.totalCruised} modules cruised.`,
);
process.exitCode = failed ? 1 : 0;
