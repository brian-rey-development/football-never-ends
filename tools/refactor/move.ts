import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmdirSync,
	writeFileSync,
} from "node:fs";
import path from "node:path";
import { Project } from "ts-morph";
import { isInside, mapPath } from "./pathMap.ts";
import type { PathPair } from "./pathMap.ts";
import { applyEdits, rewriteSpecifier } from "./rewrite.ts";
import type { Edit, RewriteContext } from "./rewrite.ts";
import { findScssRefs, findTsRefs } from "./specifiers.ts";
import type { Ref } from "./specifiers.ts";

export type MoveOptions = {
	root: string;
	pairs: [from: string, to: string][];
	alias?: boolean;
	dryRun?: boolean;
};

export type MoveResult = {
	filesMoved: number;
	filesRewritten: number;
	specifiersRewritten: number;
	warnings: string[];
};

type FilePlan = { oldPath: string; text: string; specifiers: number };

const SOURCE_PATTERN = /\.[cm]?[jt]sx?$/;
const SCSS_PATTERN = /\.(?:scss|sass)$/;
const SCAN_ROOTS = ["src", "tools", "analysis", "packages", "common", "public"];
const CONFIG_PATTERN =
	/^(?:tsconfig[^/]*\.json|package\.json|vitest\.config\.ts|eslint\.config\.js|knip\.[^/]+|\.dependency-cruiser\.[^/]+|\.oxfmtrc\.json|pnpm-workspace\.yaml)$/;
const RUNTIME_PATH_PATTERN =
	/import\.meta\.(?:url|dirname|filename)|__dirname|__filename/;
const STALE_LIMIT = 15;

const git = (root: string, args: string[]): string =>
	execFileSync("git", args, {
		cwd: root,
		encoding: "utf8",
		maxBuffer: 256 * 1024 * 1024,
	});

const toPosix = (value: string): string => value.split(path.sep).join("/");

const listRepoFiles = (root: string): string[] =>
	git(root, ["ls-files", "-z", "-c", "-o", "--exclude-standard"])
		.split("\0")
		.filter((file) => file !== "" && existsSync(path.join(root, file)));

const toRepoPath = (root: string, value: string): string => {
	const relative = toPosix(path.relative(root, path.resolve(root, value)));
	if (relative === "" || relative.startsWith("..")) {
		throw new Error(`"${value}" is outside the repository at ${root}`);
	}
	return relative;
};

const assertPair = (
	root: string,
	pair: PathPair,
	universe: Set<string>,
	seen: Set<string>,
): void => {
	const { from, to } = pair;
	if (!existsSync(path.join(root, from))) {
		throw new Error(`Source does not exist: ${from}`);
	}
	if (existsSync(path.join(root, to)) || universe.has(to) || seen.has(to)) {
		throw new Error(`Destination already exists or is repeated: ${to}`);
	}
	if (isInside(to, from)) {
		throw new Error(`Cannot move ${from} into itself (${to})`);
	}
	seen.add(to);
};

const assertValidPairs = (
	root: string,
	pairs: PathPair[],
	universe: Set<string>,
): void => {
	const seen = new Set<string>();
	for (const pair of pairs) {
		assertPair(root, pair, universe, seen);
	}
	for (const a of pairs) {
		for (const b of pairs) {
			if (a !== b && isInside(a.from, b.from)) {
				throw new Error(`${a.from} is nested inside ${b.from}`);
			}
		}
	}
};

const filesUnder = (pairs: PathPair[], files: string[]): string[] =>
	files.filter((file) => pairs.some(({ from }) => isInside(file, from)));

const isScannable = (file: string): boolean => {
	const top = file.split("/")[0] ?? "";
	const inRoot = !file.includes("/") || SCAN_ROOTS.includes(top);
	return inRoot && (SOURCE_PATTERN.test(file) || SCSS_PATTERN.test(file));
};

const REGEX_SPECIALS = /[$()*+.?[\\\]^{|}]/g;

const literalPattern = (from: string): RegExp => {
	const escaped = from.replace(REGEX_SPECIALS, String.raw`\$&`);
	return new RegExp(`(^|["'\`\\s=])(\\./)?${escaped}(?=$|["'\`\\s/])`, "gm");
};

const literalRewrite = (text: string, pairs: PathPair[]): string =>
	pairs.reduce(
		(acc, { from, to }) =>
			acc.replace(
				literalPattern(from),
				(_, lead: string, dot = "") => `${lead}${dot}${to}`,
			),
		text,
	);

const refsOf = (
	project: Project,
	root: string,
	file: string,
	text: string,
): { refs: Ref[]; scss: boolean } => {
	if (SCSS_PATTERN.test(file)) {
		return { refs: findScssRefs(text), scss: true };
	}
	const sf = project.createSourceFile(path.join(root, file), text, {
		overwrite: true,
	});
	return { refs: findTsRefs(sf.compilerNode), scss: false };
};

const editsFor = (
	refs: Ref[],
	file: string,
	scss: boolean,
	ctx: RewriteContext,
): Edit[] =>
	refs.flatMap((ref) => {
		const next = rewriteSpecifier(ctx, file, ref, scss);
		return next === null
			? []
			: [{ start: ref.start, end: ref.end, text: next }];
	});

const planFile = (
	project: Project,
	root: string,
	file: string,
	ctx: RewriteContext,
): FilePlan | null => {
	const original = readFileSync(path.join(root, file), "utf8");
	const { refs, scss } = refsOf(project, root, file, original);
	const edits = editsFor(refs, file, scss, ctx);
	const rewritten = applyEdits(original, edits);
	const text = CONFIG_PATTERN.test(file)
		? literalRewrite(rewritten, ctx.pairs)
		: rewritten;
	return text === original
		? null
		: { oldPath: file, text, specifiers: edits.length };
};

const createProject = (): Project =>
	new Project({
		useInMemoryFileSystem: true,
		skipAddingFilesFromTsConfig: true,
		skipFileDependencyResolution: true,
		skipLoadingLibFiles: true,
		compilerOptions: { allowJs: true, noLib: true },
	});

const planAll = (
	root: string,
	universe: string[],
	ctx: RewriteContext,
): FilePlan[] => {
	const project = createProject();
	const targets = universe.filter(
		(file) => isScannable(file) || CONFIG_PATTERN.test(file),
	);
	return targets.flatMap((file) => {
		const plan = planFile(project, root, file, ctx);
		project.getSourceFile(path.join(root, file))?.forget();
		return plan === null ? [] : [plan];
	});
};

const isTracked = (root: string, file: string): boolean => {
	try {
		git(root, ["ls-files", "--error-unmatch", "--", file]);
		return true;
	} catch {
		return false;
	}
};

const removeEmptyParents = (root: string, file: string): void => {
	let dir = path.dirname(path.join(root, file));
	while (dir !== root && existsSync(dir) && readdirSync(dir).length === 0) {
		rmdirSync(dir);
		dir = path.dirname(dir);
	}
};

const performMoves = (root: string, pairs: PathPair[]): void => {
	for (const { from, to } of pairs) {
		mkdirSync(path.dirname(path.join(root, to)), { recursive: true });
		if (isTracked(root, from)) {
			git(root, ["mv", "--", from, to]);
		} else {
			renameSync(path.join(root, from), path.join(root, to));
		}
		removeEmptyParents(root, from);
	}
};

const writePlans = (
	root: string,
	pairs: PathPair[],
	plans: FilePlan[],
): void => {
	for (const plan of plans) {
		const destination = mapPath(pairs, plan.oldPath);
		writeFileSync(path.join(root, destination), plan.text);
	}
};

const GREP_NO_MATCH_STATUS = 1;
const GREP_ARGS = ["grep", "-nIF", "--untracked", "-e"];
const GREP_SCOPE = ["--", ".", ":!pnpm-lock.yaml"];

const isGrepNoMatch = (error: unknown): boolean =>
	error instanceof Error &&
	"status" in error &&
	error.status === GREP_NO_MATCH_STATUS;

const grepLines = (root: string, needle: string): string[] => {
	try {
		const out = git(root, [...GREP_ARGS, needle, ...GREP_SCOPE]);
		return out.split("\n").filter((line) => line !== "");
	} catch (error) {
		if (isGrepNoMatch(error)) {
			return [];
		}
		throw error;
	}
};

const staleReferences = (root: string, pairs: PathPair[]): string[] =>
	pairs
		.flatMap(({ from }) => grepLines(root, from))
		.slice(0, STALE_LIMIT)
		.map((line) => `stale path text: ${line}`);

const runtimePathWarnings = (
	root: string,
	pairs: PathPair[],
	moved: string[],
): string[] =>
	moved
		.filter((file) => SOURCE_PATTERN.test(file))
		.filter((file) =>
			RUNTIME_PATH_PATTERN.test(readFileSync(path.join(root, file), "utf8")),
		)
		.map(
			(file) =>
				`check by hand, builds paths at runtime: ${mapPath(pairs, file)}`,
		);

const buildContext = (
	root: string,
	options: MoveOptions,
	universe: Set<string>,
): RewriteContext => ({
	pairs: options.pairs.map(([from, to]) => ({
		from: toRepoPath(root, from),
		to: toRepoPath(root, to),
	})),
	alias: options.alias ?? false,
	exists: (file) => universe.has(file) || existsSync(path.join(root, file)),
});

const summarize = (
	plans: FilePlan[],
	filesMoved: number,
	warnings: string[],
): MoveResult => ({
	filesMoved,
	filesRewritten: plans.length,
	specifiersRewritten: plans.reduce((sum, p) => sum + p.specifiers, 0),
	warnings,
});

export const moveFiles = (options: MoveOptions): MoveResult => {
	const root = path.resolve(options.root);
	const files = listRepoFiles(root);
	const universe = new Set(files);
	const ctx = buildContext(root, options, universe);
	const { pairs } = ctx;
	assertValidPairs(root, pairs, universe);
	const plans = planAll(root, files, ctx);
	const moved = filesUnder(pairs, files);
	const warnings = runtimePathWarnings(root, pairs, moved);
	if (options.dryRun !== true) {
		performMoves(root, pairs);
		writePlans(root, pairs, plans);
		warnings.push(...staleReferences(root, pairs));
	}
	return summarize(plans, moved.length, warnings);
};

const USAGE =
	"Usage: node tools/refactor/move.ts [--alias] [--dry-run] [--root <dir>] <from> <to> [<from> <to> ...]";

const pairUp = (values: string[], base: string): [string, string][] =>
	Array.from({ length: values.length / 2 }, (_, i) => [
		path.resolve(base, values[i * 2] ?? ""),
		path.resolve(base, values[i * 2 + 1] ?? ""),
	]);

type Flags = {
	positional: string[];
	explicitRoot: string | null;
	alias: boolean;
	dryRun: boolean;
};

const parseFlags = (argv: string[]): Flags => {
	const rootAt = argv.indexOf("--root");
	const explicitRoot =
		rootAt === -1 ? null : path.resolve(argv[rootAt + 1] ?? "");
	const rest = argv.filter(
		(_, i) => rootAt === -1 || (i !== rootAt && i !== rootAt + 1),
	);
	return {
		explicitRoot,
		alias: rest.includes("--alias"),
		dryRun: rest.includes("--dry-run"),
		positional: rest.filter((arg) => !arg.startsWith("--")),
	};
};

const parseArgs = (argv: string[]): MoveOptions => {
	const { positional, explicitRoot, alias, dryRun } = parseFlags(argv);
	if (positional.length === 0 || positional.length % 2 !== 0) {
		throw new Error(USAGE);
	}
	const root =
		explicitRoot ?? git(process.cwd(), ["rev-parse", "--show-toplevel"]).trim();
	const pairs = pairUp(positional, explicitRoot ?? process.cwd());
	return { root, pairs, alias, dryRun };
};

const main = (): void => {
	const started = performance.now();
	const options = parseArgs(process.argv.slice(2));
	const result = moveFiles(options);
	const seconds = ((performance.now() - started) / 1000).toFixed(1);
	const mode = options.dryRun === true ? " (dry run, nothing written)" : "";
	console.log(
		`moved ${result.filesMoved} files, rewrote ${result.filesRewritten} files (${result.specifiersRewritten} specifiers) in ${seconds}s${mode}`,
	);
	for (const warning of result.warnings) {
		console.warn(`warning: ${warning}`);
	}
};

if (process.argv[1] === import.meta.filename) {
	try {
		main();
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
