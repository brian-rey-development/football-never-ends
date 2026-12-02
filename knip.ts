import type { KnipConfig } from "knip";

// `knip` checks everything with the tests as entries. `knip --production` leaves the tests out, so an export that only a test reaches shows up, unless the file also uses it itself, because that is a seam the test pins and not dead code. The `!` marks the entries of the shipped app and of the scripts that run from package.json.
const production = process.argv.includes("--production");

const config: KnipConfig = {
	ignoreExportsUsedInFile: production,
	// Test support is reached by the harness scripts, and what it exports exists for the tests
	ignoreIssues: production ? { "src/test/**": ["exports", "types"] } : {},
	workspaces: {
		".": {
			entry: [
				"src/ui/index.tsx!",
				"src/worker/index.ts!",
				"tools/**/*.{ts,js}!",
				"!tools/**/*.test.ts!",
				"analysis/**/*.ts!",
				"!analysis/**/*.test.ts!",
				"public/css/{light,dark}.scss!",
				"public/sw.js!",
			],
			project: [
				"src/**!",

				"tools/**!",
				"analysis/**!",
				"public/css/**!",
			],
		},
		"packages/*": {
			entry: ["**/*.test.browser.tsx"],
			project: ["src/**!"],
		},
	},
	// The Bootstrap partials are imported by file path from public/css/light.scss, and the flag images are copied by path from node_modules/flag-icons in tools/build/copyFiles.ts, neither of which knip resolves
	ignoreDependencies: ["bootstrap", "flag-icons"],
	ignore: [
		// engine.js is typed by this declaration file, which TypeScript pairs with it without an import
		"src/ui/util/flatFace/engine.d.ts",
		// A module augmentation of @fne/contract that TypeScript loads through the tsconfig include, with no import
		"src/worker/views/viewPayloads.ts",
	],
};

export default config;
