import path from "node:path";
import {
	isInside,
	mapPath,
	relativeSpecifier,
	stripExtension,
} from "./pathMap.ts";
import type { PathPair } from "./pathMap.ts";
import type { Ref } from "./specifiers.ts";

export type Edit = { start: number; end: number; text: string };

export type RewriteContext = {
	pairs: PathPair[];
	alias: boolean;
	exists: (file: string) => boolean;
};

type Form = "explicit" | "noext" | "jsext" | "dir";
type Resolved = { file: string; form: Form };
type Candidate = Resolved;

const TS_EXTENSIONS = [".ts", ".tsx"];
const INDEX_NAMES = ["index.ts", "index.tsx"];
const SCSS_EXTENSIONS = [".scss", ".sass", ".css"];
const SUFFIX_PATTERN = /[#?].*$/;
const PACKAGE_SOURCE = /^packages\/([^/]+)\/src\//;

export const isRelativeSpecifier = (value: string): boolean =>
	value === "." ||
	value === ".." ||
	value.startsWith("./") ||
	value.startsWith("../");

const firstExisting = (
	candidates: Candidate[],
	exists: (file: string) => boolean,
): Resolved | null => candidates.find((c) => exists(c.file)) ?? null;

const tsCandidates = (base: string): Candidate[] => {
	const jsStem = base.replace(/\.(m|c)?js$/, "");
	const fromJs: Candidate[] =
		jsStem === base
			? []
			: TS_EXTENSIONS.map((ext) => ({ file: jsStem + ext, form: "jsext" }));
	return [
		{ file: base, form: "explicit" },
		...fromJs,
		...TS_EXTENSIONS.map((ext): Candidate => ({
			file: base + ext,
			form: "noext",
		})),
		...INDEX_NAMES.map((name): Candidate => ({
			file: path.posix.join(base, name),
			form: "dir",
		})),
	];
};

const scssCandidates = (base: string): Candidate[] => {
	const dir = path.posix.dirname(base);
	const name = path.posix.basename(base);
	const forExtension = (ext: string): Candidate[] => [
		{ file: base + ext, form: "noext" },
		{ file: path.posix.join(dir, `_${name}${ext}`), form: "noext" },
		{ file: path.posix.join(base, `_index${ext}`), form: "dir" },
		{ file: path.posix.join(base, `index${ext}`), form: "dir" },
	];
	return [
		{ file: base, form: "explicit" },
		...SCSS_EXTENSIONS.flatMap(forExtension),
	];
};

const resolveSpecifier = (
	base: string,
	scss: boolean,
	ctx: RewriteContext,
): Resolved => {
	const candidates = scss ? scssCandidates(base) : tsCandidates(base);
	return (
		firstExisting(candidates, ctx.exists) ?? { file: base, form: "explicit" }
	);
};

const packageAlias = (target: string, importer: string): string | null => {
	const match = PACKAGE_SOURCE.exec(target);
	const name = match?.[1];
	if (name === undefined || isInside(importer, `packages/${name}`)) {
		return null;
	}
	return `@fne/${name}`;
};

const adaptScssName = (file: string, original: string): string => {
	let name = path.posix.basename(file);
	if (!path.posix.basename(original).startsWith("_")) {
		name = name.replace(/^_/, "");
	}
	return /\.(s?css|sass)$/.test(original) ? name : stripExtension(name);
};

const shapeTarget = (
	resolved: Resolved,
	newTarget: string,
	original: string,
	scss: boolean,
): string => {
	if (resolved.form === "jsext") {
		return `${stripExtension(newTarget)}.js`;
	}
	if (resolved.form !== "noext") {
		return newTarget;
	}
	if (!scss) {
		return stripExtension(newTarget);
	}
	return path.posix.join(
		path.posix.dirname(newTarget),
		adaptScssName(newTarget, original),
	);
};

const buildFromResolved = (
	resolved: Resolved,
	newTarget: string,
	importerDir: string,
	original: string,
	scss: boolean,
): string => {
	const isIndex = /^_?index\.[^.]+$/.test(path.posix.basename(newTarget));
	if (resolved.form === "dir" && isIndex) {
		return relativeSpecifier(importerDir, path.posix.dirname(newTarget));
	}
	return relativeSpecifier(
		importerDir,
		shapeTarget(resolved, newTarget, original, scss),
	);
};

const keepDotless = (original: string, built: string): string =>
	!original.startsWith(".") && built.startsWith("./") ? built.slice(2) : built;

const isLocalRef = (
	rawPath: string,
	base: string,
	scss: boolean,
	ctx: RewriteContext,
): boolean =>
	isRelativeSpecifier(rawPath) ||
	(scss && firstExisting(scssCandidates(base), ctx.exists) !== null);

type Moved = { newTarget: string; newImporter: string };

type Build = {
	resolved: Resolved;
	moved: Moved;
	rawPath: string;
	scss: boolean;
};

const movedPaths = (
	ctx: RewriteContext,
	importer: string,
	target: string,
): Moved | null => {
	const newTarget = mapPath(ctx.pairs, target);
	const newImporter = mapPath(ctx.pairs, importer);
	return newTarget === target && newImporter === importer
		? null
		: { newTarget, newImporter };
};

const buildSpecifier = (ctx: RewriteContext, input: Build): string => {
	const { resolved, moved, rawPath, scss } = input;
	const { newTarget, newImporter } = moved;
	const aliased = ctx.alias ? packageAlias(newTarget, newImporter) : null;
	if (aliased !== null) {
		return aliased;
	}
	const importerDir = path.posix.dirname(newImporter);
	return keepDotless(
		rawPath,
		buildFromResolved(resolved, newTarget, importerDir, rawPath, scss),
	);
};

const withTrailingSlash = (built: string, rawPath: string): string =>
	rawPath.endsWith("/") && !built.endsWith("/") ? `${built}/` : built;

export const rewriteSpecifier = (
	ctx: RewriteContext,
	importer: string,
	ref: Ref,
	scss: boolean,
): string | null => {
	const [rawPath = ""] = ref.value.split(SUFFIX_PATTERN);
	const base = path.posix.join(path.posix.dirname(importer), rawPath);
	if (!isLocalRef(rawPath, base, scss, ctx)) {
		return null;
	}
	const resolved = resolveSpecifier(base, scss, ctx);
	const moved = movedPaths(ctx, importer, resolved.file);
	if (moved === null) {
		return null;
	}
	const built = buildSpecifier(ctx, { resolved, moved, rawPath, scss });
	const next =
		withTrailingSlash(built, rawPath) + ref.value.slice(rawPath.length);
	return next === ref.value ? null : next;
};

export const applyEdits = (text: string, edits: Edit[]): string => {
	const ordered = [...edits].sort((a, b) => b.start - a.start);
	return ordered.reduce(
		(acc, edit) => acc.slice(0, edit.start) + edit.text + acc.slice(edit.end),
		text,
	);
};
