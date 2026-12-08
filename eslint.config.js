import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import globals from "globals";
import nkzw from "@nkzw/eslint-config";
import { defineConfig, globalIgnores } from "eslint/config";
import pluginJsxA11y from "eslint-plugin-jsx-a11y";
import importZod from "eslint-plugin-import-zod";
import { inlineCopy } from "./tools/lib/copyLintRules.js";
import {
	DESIGN_ALLOWLIST_FILE,
	checkDesignAllowlist,
	designPlugin,
} from "./tools/lib/designLintRules.js";
import {
	ALLOWLIST_FILE,
	checkAllowlist,
	screenPlugin,
} from "./tools/lib/screenLintRules.js";

// We want to manually specify our own globals for different folders
let found = false;
for (const row of nkzw) {
	if (row.languageOptions?.globals) {
		delete row.languageOptions.globals;
		found = true;
	}
}
if (!found) {
	throw new Error("Did not find any globals to delete");
}

// Get any globals that are safe to use in both the browser and worker
const getCommonGlobals = (a, b) => {
	const merged = {};
	for (const [key, value] of Object.entries(a)) {
		if (b[key] !== undefined) {
			merged[key] = value;
		}
	}
	for (const [key, value] of Object.entries(b)) {
		if (a[key] !== undefined) {
			merged[key] = value;
		}
	}
	return merged;
};
const commonGlobals = getCommonGlobals(globals.browser, globals.sharedWorker);

// Package tests run under the root vitest, so their imports resolve against the root package.json as well as the package's own. Production files in a package only see the package's own dependencies.
const packagesDir = path.join(import.meta.dirname, "packages");
const packageTestConfigs = readdirSync(packagesDir, { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.map((entry) => ({
		files: [
			`packages/${entry.name}/**/*.test.{ts,tsx}`,
			`packages/${entry.name}/**/*.test.browser.{ts,tsx}`,
		],
		rules: {
			"import-x/no-extraneous-dependencies": [
				"error",
				{
					packageDir: [import.meta.dirname, path.join(packagesDir, entry.name)],
				},
			],
		},
	}));

// Boundaries that used to be tests scanning source text. A rule fails at the offending line in the editor, a test failed somewhere else after a full run.
const TEST_FILES = [
	"**/*.test.{ts,tsx}",
	"**/*.test.browser.{ts,tsx}",
	"src/test/**",
];

const COLLEGE_STORE_NAME = "^college(Teams|Seasons|Weeks|Rosters)$";
const COLLEGE_MESSAGE =
	"Only the college module touches college storage. Ask it for college rows instead.";
const collegeStorage = [
	{
		selector: `Literal[value=/${COLLEGE_STORE_NAME}/]`,
		message: COLLEGE_MESSAGE,
	},
	{
		selector: `TemplateElement[value.cooked=/${COLLEGE_STORE_NAME}/]`,
		message: COLLEGE_MESSAGE,
	},
	{
		selector: "MemberExpression[object.name='PLAYER'][property.name='COLLEGE']",
		message: COLLEGE_MESSAGE,
	},
];

const STORE_METHODS =
	"transaction|objectStore|getAll|getAllFromIndex|get|count|getAllKeys|getFromIndex|getKey";
const PLAYERS_MESSAGE =
	"Reads through the cache and the merged stores never return a college row, but opening the players store by name goes around both. Check that this file skips college rows, then add it to PLAYERS_STORE_CHECKED in eslint.config.js.";
const OPENS_PLAYERS =
	":matches([arguments.0.value='players'], [arguments.0.elements.0.value='players'])";
const playersStore = [
	{
		selector: `CallExpression[callee.property.name=/^(${STORE_METHODS})$/]${OPENS_PLAYERS}`,
		message: PLAYERS_MESSAGE,
	},
	{
		selector: `CallExpression[callee.name=/^(${STORE_METHODS})$/]${OPENS_PLAYERS}`,
		message: PLAYERS_MESSAGE,
	},
];

const COLLEGE_STORE_ALLOWED = [
	"src/worker/core/college/**",
	"src/worker/db/migrations/079-college-stores/**",
	"src/common/constants.ts",
	"src/common/isCollegePlayer.ts",
];
const PLAYERS_STORE_CHECKED = [
	"src/worker/api/league.ts",
	"src/worker/core/college/**",
	"src/worker/core/debug/compositeRatingDists.ts",
	"src/worker/core/debug/countPositions.ts",
	"src/worker/core/debug/countSkills.ts",
	"src/worker/core/debug/recomputeHallOfFame.ts",
	"src/worker/core/debug/recomputeOvr.ts",
	"src/worker/core/league/createStream/**",
	"src/worker/core/player/remove.ts",
	"src/worker/db/**",
	"src/worker/util/formatEventText.ts",
	"src/worker/views/frivolitiesDraftClasses.ts",
	"src/worker/views/most/rank.ts",
	"src/worker/views/player.ts",
];
const FACE_ADAPTER = "src/worker/util/generateFaceWith.ts";
const mathRandomWrite = [
	{
		selector:
			"AssignmentExpression[left.type='MemberExpression'][left.object.name='Math'][left.property.name='random']",
		message: `Nothing replaces Math.random in production code, so every rule takes an rng. ${FACE_ADAPTER} is the one place, because facesjs has no rng option.`,
	},
];

// Every family list carries the Math.random rule, since a later config replaces an earlier one for the same file
const restrict = (...families) => ({
	"no-restricted-syntax": ["error", ...families.flat(), ...mathRandomWrite],
});

const boundaryConfigs = [
	{
		files: ["**/*.{ts,tsx}"],
		ignores: TEST_FILES,
		rules: restrict(),
	},
	{
		files: ["src/**/*.{ts,tsx}"],
		ignores: TEST_FILES,
		rules: restrict(collegeStorage, playersStore),
	},
	{
		files: COLLEGE_STORE_ALLOWED,
		ignores: TEST_FILES,
		rules: restrict(playersStore),
	},
	{
		files: PLAYERS_STORE_CHECKED,
		ignores: TEST_FILES,
		rules: restrict(collegeStorage),
	},
	{
		files: ["src/worker/core/college/**", "src/worker/db/connectLeague.ts"],
		ignores: TEST_FILES,
		rules: restrict(),
	},
	{
		files: ["src/ui/**/*.{ts,tsx}"],
		ignores: TEST_FILES,
		rules: restrict(collegeStorage, playersStore, inlineCopy),
	},
	{
		files: ["packages/ui/src/**/*.{ts,tsx}"],
		ignores: TEST_FILES,
		rules: restrict(inlineCopy),
	},
];

const screenAllowlist = checkAllowlist(
	JSON.parse(
		readFileSync(path.join(import.meta.dirname, ALLOWLIST_FILE), "utf8"),
	),
	import.meta.dirname,
);

// One way to build a screen, described under Screens in ARCHITECTURE.md. The allowlist names only the SVG art files and only shrinks
const screenPattern = {
	files: ["src/ui/views/**/*.{ts,tsx}"],
	ignores: TEST_FILES,
	plugins: { fne: screenPlugin },
	rules: {
		"fne/screen-pattern": [
			"error",
			{ root: import.meta.dirname, ...screenAllowlist },
		],
	},
};

const designAllowlist = checkDesignAllowlist(
	JSON.parse(
		readFileSync(path.join(import.meta.dirname, DESIGN_ALLOWLIST_FILE), "utf8"),
	),
	import.meta.dirname,
);

// The design rules of docs/design.md. Each allowlist maps a file to the violations it still has, and only shrinks
const designRules = {
	files: ["src/ui/**/*.tsx"],
	ignores: TEST_FILES,
	plugins: { "fne-design": designPlugin },
	rules: Object.fromEntries(
		Object.entries(designAllowlist).map(([rule, allowed]) => [
			`fne-design/${rule}`,
			["error", { root: import.meta.dirname, allowed }],
		]),
	),
};

export default defineConfig(
	globalIgnores(["analysis/", "build/", "tools/playoff-seed-odds-winning.js"]),
	{ files: ["**/*.{js,jsx,ts,tsx}"] },
	...nkzw,
	...importZod.configs.recommended,
	pluginJsxA11y.flatConfigs.recommended,
	{
		rules: {
			"@nkzw/no-instanceof": "off",
			"@typescript-eslint/no-explicit-any": "error",
			// An interface with one extends clause is how a module fills a @fne/contract registry by augmentation
			"@typescript-eslint/no-empty-object-type": [
				"error",
				{ allowInterfaces: "with-single-extends" },
			],
			// Really just want to disable in TSX files, where this pattern is actually needed https://github.com/typescript-eslint/typescript-eslint/issues/4062
			"@typescript-eslint/no-unnecessary-type-constraint": "off",
			"import-x/extensions": ["error", "ignorePackages"],
			"import-x/no-namespace": "off",
			"no-console": "off",
			"no-empty": "off",
			"no-self-compare": "error",
			"no-undef": "error", // TypeScript catches most of these, except worker/browser differences. Would be nice to somehow get TypeScript to place nicely here, but it doens't like my cross-folder imports, even type imports
			"perfectionist/sort-interfaces": "off",
			"perfectionist/sort-jsx-props": "off",
			"perfectionist/sort-objects": "off",
			"perfectionist/sort-object-types": "off",
			"react/display-name": "off",
			"react/jsx-key": "off", // Too many false positives, like on DataTableRow.data
			"react/jsx-no-target-blank": "off", // https://developer.mozilla.org/en-US/docs/Web/HTML/Attributes/rel/noopener  Note: Setting target="_blank" on <a>, <area> and <form> elements implicitly provides the same rel behavior as setting rel="noopener" which does not set window.opener.
			"react/jsx-sort-props": "off",
			"react/no-unescaped-entities": "off",

			// Would be nice to enable these
			"react-hooks/refs": "off",
			"react-hooks/set-state-in-effect": "off",

			"require-await": "error",
			"sort-destructure-keys/sort-destructure-keys": "off",
			"sort-keys-fix/sort-keys-fix": "off",
			"typescript-sort-keys/interface": "off",
			"unicorn/consistent-function-scoping": "off",
			"unicorn/numeric-separators-style": "off",
			"unicorn/prefer-string-replace-all": "off", // replaceAll fails in some cases, idk why, but shows up in error logs and someone complained
			"unicorn/prefer-ternary": "off",
			"unicorn/prefer-top-level-await": "off", // Safari 27

			// Nice for catching if(0){} but too many false positives for object checks that can't be disabled
			/*"@typescript-eslint/strict-boolean-expressions": ["error", {
				"allowString": true,
				"allowNumber": false,
				"allowNullableObject": true,
				"allowNullableBoolean": true,
				"allowNullableString": true,
				"allowNullableNumber": false,
				"allowAny": true
			}],*/
		},
	},
	{
		ignores: ["public/sw.js"],
		files: [
			"src/ui/**/*.{js,jsx,ts,tsx}",
			"packages/field3d/src/**/*.ts",
			"public/**/*.js",
		],
		languageOptions: {
			globals: {
				...globals.browser,
				__NODE_ENV: "readonly",

				// This is needed for no-undef
				AlgorithmIdentifier: false,
				BufferSource: false,
				HTMLCollectionOf: false,
				ReadableStreamController: false,
				StripeCheckoutHandler: false,
				stripe: false,
			},
		},
	},
	{
		files: ["public/sw.js"],
		languageOptions: {
			globals: {
				...globals.serviceworker,
			},
		},
	},
	{
		files: ["src/worker/**/*.{js,jsx,ts,tsx}"],

		languageOptions: {
			globals: {
				...globals.sharedWorker,
				__NODE_ENV: "readonly",
				__JSON_URLS: "readonly",

				// This is needed for no-undef
				IDBValidKey: false,
				IDBTransactionMode: false,
				IDBTransactionOptions: false,
			},
		},
	},
	{
		// Common files for use in browser and worker
		ignores: ["src/ui/**/*", "src/worker/**/*", "public/**/*"],
		files: ["src/**/*.{js,jsx,ts,tsx}"],

		languageOptions: {
			globals: {
				...commonGlobals,
				__NODE_ENV: "readonly",

				// This is needed for no-undef
				HTMLLinkElement: false,
			},
		},
	},
	{
		files: ["*.{js,cjs,ts}", "tools/**/*.{js,ts}"],

		languageOptions: {
			globals: {
				...globals.node,

				// This is needed for no-undef
				NodeJS: false,
			},
		},

		rules: {
			"@typescript-eslint/no-var-requires": "off",
		},
	},
	{
		// Packages see only language builtins, except the UI package, which renders in the browser
		files: ["packages/ui/**/*.{ts,tsx}"],
		languageOptions: {
			globals: { ...globals.browser, __NODE_ENV: "readonly" },
		},
	},
	{
		// The college engine copies the stored week records it hands out, and structuredClone is the one platform function it reads
		files: ["packages/college/**/*.ts"],
		languageOptions: { globals: { structuredClone: "readonly" } },
	},
	{
		// Production code has no any. Tests still have some, which are being removed
		files: TEST_FILES,
		rules: { "@typescript-eslint/no-explicit-any": "warn" },
	},
	{
		// The registry interfaces start empty because each side fills them by module augmentation
		files: ["packages/contract/src/registry.ts"],
		rules: {
			"@typescript-eslint/no-empty-object-type": [
				"error",
				{ allowInterfaces: "always" },
			],
		},
	},
	{
		// Executive hooks and the memory code they run must not move the shared random stream, because a hook that draws from it changes the league's results depending on whether the executives were consulted. They draw from seeded generators only
		files: [
			"src/worker/core/executive/hooks/**/*.ts",
			"src/worker/core/executive/kernel/memory.ts",
			"src/worker/core/executive/gm/seasonReview.ts",
			"src/worker/core/executive/owner/jobSecurity.ts",
		],
		ignores: ["**/*.test.ts"],
		rules: {
			"no-restricted-properties": [
				"error",
				{
					object: "Math",
					property: "random",
					message: "Use a seeded generator from @fne/kernel.",
				},
			],
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["**/common/random.ts"],
							importNamePattern: "^(?!makeSeededRandom$)",
							message: "Only the seeded generator may come from common/random.",
						},
					],
				},
			],
		},
	},
	...packageTestConfigs,
	...boundaryConfigs,
	screenPattern,
	designRules,
	{ files: [FACE_ADAPTER], rules: { "no-restricted-syntax": "off" } },
);
