// The screen pattern of ARCHITECTURE.md, as one ESLint rule. No file in src/ui/views sets className, except on the SVG elements of the art files listed under svgArt in tools/screen-allowlist.json, which holds that one list and nothing else. A listed file with no drawing left fails, so the list can only shrink. Plain JS so eslint.config.js can import it.
import { existsSync } from "node:fs";
import path from "node:path";

export const ALLOWLIST_FILE = "tools/screen-allowlist.json";
const VIEWS = "src/ui/views/";
const LIST = "svgArt";
const MESSAGE =
	"A screen styles itself through @fne/ui components and their props, never className. See Screens in ARCHITECTURE.md.";

// Elements whose look is the drawing itself, so a field diagram or an icon can keep classes for its strokes and fills
const SVG_TAGS = new Set([
	"circle",
	"clipPath",
	"defs",
	"ellipse",
	"g",
	"line",
	"linearGradient",
	"marker",
	"mask",
	"path",
	"pattern",
	"polygon",
	"polyline",
	"radialGradient",
	"rect",
	"stop",
	"svg",
	"symbol",
	"text",
	"tspan",
	"use",
]);

const isSvgElement = (attribute) => {
	const element = attribute.parent;
	return (
		element.type === "JSXOpeningElement" &&
		element.name.type === "JSXIdentifier" &&
		SVG_TAGS.has(element.name.name)
	);
};

const relativeFile = (filename, root) =>
	path.relative(root, filename).split(path.sep).join("/");

const onClassName = (context, scope) => (node) => {
	if (!scope.inViews) {
		return;
	}
	if (scope.art && node.type === "JSXAttribute" && isSvgElement(node)) {
		scope.artUses += 1;
		return;
	}
	context.report({ node, message: MESSAGE });
};

const onExit = (context, scope) => (program) => {
	if (scope.art && scope.artUses === 0) {
		context.report({
			node: program,
			message: `${scope.file} has no SVG drawing left. Remove it from "${LIST}" in ${ALLOWLIST_FILE}, so the list only shrinks.`,
		});
	}
};

const create = (context) => {
	const { root, svgArt } = context.options[0];
	const file = relativeFile(context.filename, root);
	const scope = {
		file,
		inViews: file.startsWith(VIEWS),
		art: svgArt.includes(file),
		artUses: 0,
	};
	const listener = onClassName(context, scope);
	return {
		"JSXAttribute[name.name='className']": listener,
		"ObjectExpression > Property[key.name='className']": listener,
		"Program:exit": onExit(context, scope),
	};
};

const OPTIONS_SCHEMA = {
	type: "object",
	properties: {
		root: { type: "string" },
		[LIST]: { type: "array", items: { type: "string" } },
	},
	required: ["root", LIST],
	additionalProperties: false,
};

/** @type {import("eslint").ESLint.Plugin} */
export const screenPlugin = {
	rules: {
		"screen-pattern": {
			meta: { type: "problem", schema: [OPTIONS_SCHEMA] },
			create,
		},
	},
};

const listProblems = (files, root) => [
	...files
		.filter((file) => !existsSync(path.join(root, file)))
		.map((file) => `${file} in "${LIST}" does not exist`),
	...(files.some((file, i) => i > 0 && files[i - 1] >= file)
		? [`"${LIST}" must be sorted with no repeats`]
		: []),
];

const keyProblems = (allowlist) =>
	Object.keys(allowlist)
		.filter((key) => key !== LIST)
		.map((key) => `"${key}" is not allowed, only "${LIST}" may be listed`);

// A deleted or renamed file left in the list would hide nothing and never fail its own lint, and any other key would let a screen opt out of the pattern, so loading the config fails instead
export const checkAllowlist = (allowlist, root) => {
	const problems = [
		...keyProblems(allowlist),
		...listProblems(allowlist[LIST] ?? [], root),
	];
	if (problems.length > 0) {
		throw new Error(`${ALLOWLIST_FILE}: ${problems.join("; ")}`);
	}
	return allowlist;
};
