import { readFileSync } from "node:fs";
import { analyzeSource, type FileStats } from "./analyze.ts";
import { LAYERS, layerOf, listProductionFiles } from "./files.ts";
import type { Contributor, Contributors, Metrics } from "./ratchet.ts";

export const OVERSIZED_FILE_LINES = 800;
const TOP_CONTRIBUTORS = 5;
const LIST_SEPARATOR = ".";
export const OVERSIZED_KEY = "filesOver800";

type Pick = (stats: FileStats) => number;
type Spec = { key: string; pick: Pick; perLayer: boolean };

const SPECS: readonly Spec[] = [
	{ key: "lines", pick: (s) => s.lines, perLayer: true },
	{ key: "fnOver20", pick: (s) => s.longFunctions, perLayer: true },
	{ key: "fnOver50", pick: (s) => s.hugeFunctions, perLayer: true },
	{ key: "any", pick: (s) => s.anyTypes, perLayer: false },
	{ key: "asUnknownAs", pick: (s) => s.unknownCasts, perLayer: false },
	{ key: "tsSuppress", pick: (s) => s.tsSuppressions, perLayer: false },
	{ key: "eslintDisable", pick: (s) => s.eslintDisables, perLayer: false },
];

export type FileEntry = { file: string; stats: FileStats };

export type Measured = {
	metrics: Metrics;
	contributors: Contributors;
	oversizedFiles: Contributor[];
};

export const scanFiles = (root: string): FileEntry[] =>
	listProductionFiles(root).map((file) => ({
		file,
		stats: analyzeSource(file, readFileSync(`${root}/${file}`, "utf8")),
	}));

const metricKey = (spec: Spec, file: string) =>
	spec.perLayer ? `${spec.key}${LIST_SEPARATOR}${layerOf(file)}` : spec.key;

const emptyKeys = (spec: Spec) =>
	spec.perLayer
		? LAYERS.map((l) => `${spec.key}${LIST_SEPARATOR}${l}`)
		: [spec.key];

const topContributors = (entries: readonly Contributor[]) =>
	entries
		.filter((entry) => entry.count > 0)
		.sort((a, b) => b.count - a.count || a.file.localeCompare(b.file))
		.slice(0, TOP_CONTRIBUTORS);

const measureSpec = (spec: Spec, entries: readonly FileEntry[]) => {
	const byKey = new Map<string, Contributor[]>(
		emptyKeys(spec).map((key) => [key, []]),
	);
	for (const { file, stats } of entries) {
		byKey.get(metricKey(spec, file))?.push({ file, count: spec.pick(stats) });
	}
	return [...byKey].map(([key, files]) => ({
		key,
		value: files.reduce((total, entry) => total + entry.count, 0),
		top: topContributors(files),
	}));
};

const findOversized = (entries: readonly FileEntry[]): Contributor[] =>
	entries
		.filter(({ stats }) => stats.lines > OVERSIZED_FILE_LINES)
		.map(({ file, stats }) => ({ file, count: stats.lines }))
		.sort((a, b) => b.count - a.count || a.file.localeCompare(b.file));

export const measureEntries = (entries: readonly FileEntry[]): Measured => {
	const rows = SPECS.flatMap((spec) => measureSpec(spec, entries));
	const oversizedFiles = findOversized(entries);
	return {
		metrics: {
			...Object.fromEntries(rows.map((row) => [row.key, row.value])),
			[OVERSIZED_KEY]: oversizedFiles.length,
		},
		contributors: {
			...Object.fromEntries(rows.map((row) => [row.key, row.top])),
			[OVERSIZED_KEY]: oversizedFiles.slice(0, TOP_CONTRIBUTORS),
		},
		oversizedFiles,
	};
};
