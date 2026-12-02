import { existsSync, readFileSync, readdirSync } from "node:fs";
import * as z from "zod";
import type { Metrics } from "./ratchet.ts";

const CYCLE_RULE = "src-cycle";

const manifestSchema = z.object({
	dependencies: z.record(z.string(), z.string()).optional(),
	devDependencies: z.record(z.string(), z.string()).optional(),
});

const readJson = (file: string): unknown =>
	JSON.parse(readFileSync(file, "utf8"));

// lint-deps already fails when the live count passes this number, so the committed cap is the cycle count
export const readCycles = (root: string): Metrics => {
	const baselines = z
		.record(z.string(), z.number())
		.parse(readJson(`${root}/tools/lintDeps.baseline.json`));
	return { cycles: baselines[CYCLE_RULE] ?? 0 };
};

const manifestNames = (root: string): [string, string][] => {
	const packages = readdirSync(`${root}/packages`).filter((name) =>
		existsSync(`${root}/packages/${name}/package.json`),
	);
	return [
		["root", `${root}/package.json`],
		...packages.map((name): [string, string] => [
			name,
			`${root}/packages/${name}/package.json`,
		]),
	];
};

export const readDependencyCounts = (root: string): Metrics =>
	Object.fromEntries(
		manifestNames(root).flatMap(([name, file]) => {
			const manifest = manifestSchema.parse(readJson(file));
			return [
				[
					`dependencies.${name}`,
					Object.keys(manifest.dependencies ?? {}).length,
				],
				[
					`devDependencies.${name}`,
					Object.keys(manifest.devDependencies ?? {}).length,
				],
			];
		}),
	);
