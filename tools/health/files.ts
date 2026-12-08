import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

export const LAYERS = [
	"packages/college",
	"packages/contract",
	"packages/field",
	"packages/field3d",
	"packages/football",
	"packages/kernel",
	"packages/ui",
	"src/common",
	"src/ui",
	"src/worker",
	"tools",
] as const;

export type Layer = (typeof LAYERS)[number];

// Tables of names, colors and columns that are long because the data is long, not because the code is
export const DATA_TABLES: ReadonlySet<string> = new Set([
	"src/common/collegeIdentity.ts",
	"src/common/nflTeams/afcEast.ts",
	"src/common/nflTeams/afcNorth.ts",
	"src/common/nflTeams/afcSouth.ts",
	"src/common/nflTeams/afcWest.ts",
	"src/common/nflTeams/nfcEast.ts",
	"src/common/nflTeams/nfcNorth.ts",
	"src/common/nflTeams/nfcSouth.ts",
	"src/common/nflTeams/nfcWest.ts",
	"src/common/statsTables.ts",
	"src/common/teamInfos.ts",
	"tools/colleges-football.js",
]);

const SOURCE_FILE = /\.(?:[cm]?js|tsx?)$/;
const TEST_FILE = /\.(?:test|bench)\.(?:browser\.)?[cm]?[jt]sx?$/;
const TEST_SUPPORT =
	/(?:^|\/)(?:src\/test|testing|generated)\/|(?:^|\/)(?:testHelpers|fixtures)\.tsx?$/;

export const layerOf = (file: string): Layer | undefined =>
	LAYERS.find((layer) => file.startsWith(`${layer}/`));

export const isProduction = (file: string) =>
	SOURCE_FILE.test(file) &&
	!TEST_FILE.test(file) &&
	!TEST_SUPPORT.test(file) &&
	!DATA_TABLES.has(file) &&
	layerOf(file) !== undefined;

export const listProductionFiles = (root: string): string[] =>
	execFileSync(
		"git",
		["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
		{ cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
	)
		.split("\0")
		.filter((file) => isProduction(file) && existsSync(`${root}/${file}`));
