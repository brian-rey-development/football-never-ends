import { LAYERS } from "./files.ts";
import { OVERSIZED_KEY } from "./measure.ts";
import { SLOW_KEYS, type Metrics, type SlowMetrics } from "./ratchet.ts";

const GLOBAL_KEYS = [
	OVERSIZED_KEY,
	"any",
	"asUnknownAs",
	"tsSuppress",
	"eslintDisable",
	"cycles",
];
const LAYER_COLUMNS = ["lines", "fnOver20", "fnOver50"];

const cell = (baseline: Metrics, current: Metrics, key: string) => {
	const value = current[key];
	if (value === undefined) {
		return "-";
	}
	const before = baseline[key];
	if (before === undefined || before === value) {
		return String(value);
	}
	const delta = value - before;
	return `${value} (${delta > 0 ? "+" : ""}${delta})`;
};

const pad = (text: string, width: number) => text.padEnd(width);

const toTable = (rows: string[][]) => {
	const widths = rows[0]!.map((_, i) =>
		Math.max(...rows.map((r) => r[i]!.length)),
	);
	return rows
		.map((row) =>
			row
				.map((text, i) => pad(text, widths[i]!))
				.join("  ")
				.trimEnd(),
		)
		.join("\n");
};

const layerTable = (baseline: Metrics, current: Metrics) =>
	toTable([
		["layer", "lines", "fn>20", "fn>50"],
		...LAYERS.map((layer) => [
			layer,
			...LAYER_COLUMNS.map((c) => cell(baseline, current, `${c}.${layer}`)),
		]),
	]);

const globalTable = (baseline: Metrics, current: Metrics) =>
	toTable([
		["metric", "value"],
		...GLOBAL_KEYS.map((key) => [key, cell(baseline, current, key)]),
	]);

const dependencyTable = (baseline: Metrics, current: Metrics) =>
	toTable([
		["dependencies", "prod", "dev"],
		...Object.keys(current)
			.filter((key) => key.startsWith("dependencies."))
			.map((key) => {
				const name = key.slice(key.indexOf(".") + 1);
				return [
					name,
					cell(baseline, current, key),
					cell(baseline, current, `devDependencies.${name}`),
				];
			}),
	]);

const slowLines = (baseline: SlowMetrics, current: SlowMetrics) =>
	SLOW_KEYS.filter(
		(key) => current[key] !== undefined || baseline[key] !== undefined,
	)
		.map(
			(key) =>
				`${key}: ${current[key] ?? "not measured"} (baseline ${baseline[key] ?? "none"})`,
		)
		.join("\n");

export const formatReport = (
	baseline: Metrics,
	current: Metrics,
	slow: { baseline: SlowMetrics; current: SlowMetrics },
) =>
	[
		layerTable(baseline, current),
		globalTable(baseline, current),
		dependencyTable(baseline, current),
		slowLines(slow.baseline, slow.current),
	]
		.filter((block) => block !== "")
		.join("\n\n");
