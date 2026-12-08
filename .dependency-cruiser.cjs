const { readdirSync, readFileSync } = process.getBuiltinModule("node:fs");

// Dependency direction from decision 4 in docs/cleanup.md. Rules at "error" guard packages/ and fail `pnpm lint`. The src cycle rule is a "warn" gated by tools/lintDeps.baseline.json, so the existing cycles are tolerated but their count may only go down; lower the baseline whenever a task removes cycles.

const EXECUTIVE = "^src/worker/core/executive/";
const EXECUTIVE_ENTRIES = String.raw`^src/worker/core/executive/(gm/|owner/|coach/|meetings/|view/)?index\.ts$`;
const COLLEGE = "^src/worker/core/college/";
const COLLEGE_ENTRY = String.raw`^src/worker/core/college/index\.ts$`;
const TEST_FILES = String.raw`(\.test\.ts$|^src/test/)`;
const EXECUTIVE_TESTING = "^src/worker/core/executive/testing/";
const EXECUTIVE_FRAME_TOOLING = String.raw`^src/worker/core/executive/text/quotes/(frames/schema|lint)\.ts$`;

// The files each package's package.json "exports" hands out, as paths from the repo root. Anything else under packages/<name>/src is private to the package.
const PACKAGE_ENTRIES = readdirSync("packages", { withFileTypes: true })
	.filter((entry) => entry.isDirectory())
	.flatMap((entry) => {
		const { exports } = JSON.parse(
			readFileSync(`packages/${entry.name}/package.json`, "utf8"),
		);
		return Object.values(exports ?? {}).map(
			(target) => `^packages/${entry.name}/${target.replace(/^\.\//, "")}$`,
		);
	});
const DEEP_IMPORT_COMMENT =
	"Code outside a package imports it only through the entries of its package.json exports, such as @fne/football or @fne/football/sim, never through @fne/<name>/src/... or a relative path into packages/<name>/src. Add an exports entry when another layer needs a new door.";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
	forbidden: [
		{
			name: "package-imports-app",
			comment:
				"Packages receive data and return data, so they never import src/, tools/ or analysis/.",
			severity: "error",
			from: { path: "^packages/" },
			to: { path: "^(src|tools|analysis)/" },
		},
		{
			name: "package-deep-import",
			comment: DEEP_IMPORT_COMMENT,
			severity: "error",
			from: { path: "^(src|tools|analysis)/" },
			to: { path: "^packages/[^/]+/src/", pathNot: PACKAGE_ENTRIES },
		},
		{
			name: "package-deep-import-sibling",
			comment: DEEP_IMPORT_COMMENT,
			severity: "error",
			from: { path: "^packages/([^/]+)/" },
			to: {
				path: "^packages/[^/]+/src/",
				pathNot: [...PACKAGE_ENTRIES, "^packages/$1/"],
			},
		},
		{
			name: "field-imports-beyond-kernel",
			comment:
				"@fne/field only knows football on a field, so it imports no package but @fne/kernel.",
			severity: "error",
			from: { path: "^packages/field/" },
			to: { path: "^packages/", pathNot: "^packages/(field|kernel)/" },
		},
		{
			name: "field3d-imports-beyond-field",
			comment:
				"@fne/field3d only draws what it is handed, so it imports no package but @fne/field and @fne/kernel.",
			severity: "error",
			from: { path: "^packages/field3d/" },
			to: { path: "^packages/", pathNot: "^packages/(field3d|field|kernel)/" },
		},
		{
			name: "kernel-imports-package",
			comment: "@fne/kernel sits at the bottom and imports no other package.",
			severity: "error",
			from: { path: "^packages/kernel/" },
			to: { path: "^packages/", pathNot: "^packages/kernel/" },
		},
		{
			name: "leaf-imports-beyond-kernel",
			comment: "@fne/ui and @fne/football import only @fne/kernel.",
			severity: "error",
			from: { path: "^packages/(ui|football)/" },
			to: { path: "^packages/", pathNot: "^packages/($1|kernel)/" },
		},
		{
			name: "contract-imports-beyond-football",
			comment:
				"@fne/contract imports only @fne/football and @fne/kernel, because the play-by-play vocabulary it describes is football domain.",
			severity: "error",
			from: { path: "^packages/contract/" },
			to: {
				path: "^packages/",
				pathNot: "^packages/(contract|football|kernel)/",
			},
		},
		{
			name: "college-imports-beyond-football",
			comment: "@fne/college imports only @fne/football and @fne/kernel.",
			severity: "error",
			from: { path: "^packages/college/" },
			to: {
				path: "^packages/",
				pathNot: "^packages/(college|football|kernel)/",
			},
		},
		{
			name: "package-cycle",
			comment: "No circular imports inside or between packages.",
			severity: "error",
			from: { path: "^packages/" },
			to: { circular: true },
		},
		{
			name: "common-imports-worker-or-ui",
			comment:
				"src/common is the code both halves share, so it imports neither the worker nor the UI. Move the shared type or pure code into src/common or a package instead.",
			severity: "error",
			from: { path: "^src/common/" },
			to: { path: "^src/(worker|ui)/" },
		},
		{
			name: "ui-imports-worker",
			comment:
				"The UI talks to the worker through toWorker and the types in @fne/contract, never by importing worker modules, not even for a type.",
			severity: "error",
			from: { path: "^src/ui/" },
			to: { path: "^src/worker/" },
		},
		{
			name: "ui-imports-football-sim",
			comment:
				"The game engine runs in the worker, so the UI never imports @fne/football/sim, not even for a type. What the UI shows of a game comes from the worker or the root @fne/football entry.",
			severity: "error",
			from: { path: "^src/ui/" },
			to: { path: "^packages/football/src/sim/" },
		},
		{
			name: "worker-imports-ui",
			comment:
				"The worker talks to the UI through toUI and the types in @fne/contract, never by importing UI modules, not even for a type.",
			severity: "error",
			from: { path: "^src/worker/" },
			to: { path: "^src/ui/" },
		},
		{
			name: "executive-deep-import",
			comment:
				"Code outside src/worker/core/executive reaches it through its six entry points (index.ts, gm, owner, coach, meetings and view), never through a file inside. The frame import tool runs in plain Node and has its own rule below.",
			severity: "error",
			from: {
				path: "^(src|tools|analysis|packages)/",
				pathNot: [EXECUTIVE, "^tools/executive/"],
			},
			to: { path: EXECUTIVE, pathNot: [EXECUTIVE_ENTRIES, EXECUTIVE_TESTING] },
		},
		{
			name: "college-deep-import",
			comment:
				"Code outside src/worker/core/college reaches it through core/college/index.ts, never through a file inside. Tests may reach in to set up fixtures.",
			severity: "error",
			from: {
				path: "^(src|tools|analysis|packages)/",
				pathNot: [COLLEGE, TEST_FILES],
			},
			to: { path: COLLEGE, pathNot: COLLEGE_ENTRY },
		},
		{
			name: "executive-testing-in-production",
			comment:
				"The kits and fixtures in executive/testing are for tests, so only test files and the test harness import them.",
			severity: "error",
			from: {
				path: "^(src|tools|analysis|packages)/",
				pathNot: [EXECUTIVE, String.raw`\.test\.tsx?$`, "^src/test/"],
			},
			to: { path: EXECUTIVE_TESTING },
		},
		{
			name: "executive-tool-deep-import",
			comment:
				"The frame import tool loads only the quote schema and lint, so it does not pull the worker in through an entry point.",
			severity: "error",
			from: { path: "^tools/executive/" },
			to: {
				path: EXECUTIVE,
				pathNot: [EXECUTIVE_ENTRIES, EXECUTIVE_FRAME_TOOLING],
			},
		},
		{
			name: "executive-imports-own-entry",
			comment:
				"The entry points are for outsiders. Inside the executive code a module imports the file that holds what it needs, which keeps the entry points out of its cycles.",
			severity: "error",
			from: { path: EXECUTIVE, pathNot: EXECUTIVE_ENTRIES },
			to: { path: EXECUTIVE_ENTRIES },
		},
		{
			name: "college-imports-draft",
			comment:
				"The college module owns the draft bridge (core/college/draft), so the pro draft depends on college and never the other way around.",
			severity: "error",
			from: { path: "^src/worker/core/college/" },
			to: { path: "^src/worker/core/draft/" },
		},
		{
			name: "draft-deep-import-college",
			comment:
				"The pro draft reaches the college module through its entry point (core/college/index.ts), which carries the draft bridge as college.draft. Tests may reach into fixtures.",
			severity: "error",
			from: {
				path: "^src/worker/core/draft/",
				pathNot: String.raw`\.test\.tsx?$`,
			},
			to: {
				path: "^src/worker/core/college/",
				pathNot: String.raw`^src/worker/core/college/index\.ts$`,
			},
		},
		{
			name: "src-cycle",
			comment:
				"Cycles inside src/ui, src/worker and src/common, counted until Wave 3 removes them. T2.3 removed every cycle that crossed between those three.",
			severity: "warn",
			from: { path: "^src/" },
			to: { circular: true },
		},
	],
	options: {
		doNotFollow: { path: "node_modules" },
		exclude: { path: "(^|/)node_modules/" },
		tsPreCompilationDeps: true,
		enhancedResolveOptions: {
			exportsFields: ["exports"],
			conditionNames: ["import", "default"],
			extensions: [".ts", ".tsx", ".js", ".json"],
		},
	},
};
