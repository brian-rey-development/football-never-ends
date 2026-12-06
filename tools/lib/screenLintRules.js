// The screen pattern of ARCHITECTURE.md, as one ESLint rule. Nothing in src/ui imports react-bootstrap, the old DataTable or useTitleBar, and no file in src/ui/views sets className, except on the SVG elements of the art files listed under svgArt. Files not yet migrated are listed per rule in tools/screen-allowlist.json, and a listed file that no longer breaks its rule fails, so the list can only shrink. Plain JS so eslint.config.js can import it.
import { existsSync } from "node:fs";
import path from "node:path";

export const ALLOWLIST_FILE = "tools/screen-allowlist.json";
const VIEWS = "src/ui/views/";
const SEE = "See Screens in ARCHITECTURE.md.";

const IMPORT_RULES = {
	bootstrap: {
		matches: (source) =>
			source === "react-bootstrap" || source.startsWith("react-bootstrap/"),
		message: `react-bootstrap is leaving the app. Build the control from @fne/ui. ${SEE}`,
	},
	dataTable: {
		matches: (source) => /\/components\/DataTable(\/|$)/.test(source),
		message: `The old DataTable is replaced by Table from @fne/ui, with usePages and FilterBar. ${SEE}`,
	},
	titleBar: {
		matches: (source) => /\/hooks\/useTitleBar(\.tsx)?$/.test(source),
		message: `useTitleBar is replaced by PageHeader, whose title also names the browser tab and the back link. ${SEE}`,
	},
};

const RULE_KINDS = [...Object.keys(IMPORT_RULES), "className"];

const CLASS_NAME_MESSAGE = `A screen styles itself through @fne/ui components and their props, never className. ${SEE}`;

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

const cleanMessage = (file, kind) =>
	`${file} no longer breaks the ${kind} rule. Remove it from "${kind}" in ${ALLOWLIST_FILE}, so the list only shrinks.`;

const reportKind = (context, program, scope, kind) => {
	const nodes = scope.found[kind];
	if (!scope.options[kind].includes(scope.file)) {
		const message = IMPORT_RULES[kind]?.message ?? CLASS_NAME_MESSAGE;
		nodes.forEach((node) => context.report({ node, message }));
	} else if (nodes.length === 0) {
		context.report({ node: program, message: cleanMessage(scope.file, kind) });
	}
};

const reportAll = (context, program, scope) => {
	RULE_KINDS.forEach((kind) => reportKind(context, program, scope, kind));
	if (scope.art && scope.artUses === 0) {
		context.report({
			node: program,
			message: cleanMessage(scope.file, "svgArt"),
		});
	}
};

const onImport = (scope) => (node) => {
	const source = node.source?.type === "Literal" ? node.source.value : "";
	for (const [kind, rule] of Object.entries(IMPORT_RULES)) {
		if (typeof source === "string" && rule.matches(source)) {
			scope.found[kind].push(node);
		}
	}
};

const onClassName = (scope) => (node) => {
	if (!scope.inViews) {
		return;
	}
	if (scope.art && node.type === "JSXAttribute" && isSvgElement(node)) {
		scope.artUses += 1;
		return;
	}
	scope.found.className.push(node);
};

const scopeOf = (context) => {
	const options = context.options[0];
	const file = relativeFile(context.filename, options.root);
	return {
		file,
		options,
		inViews: file.startsWith(VIEWS),
		art: options.svgArt.includes(file),
		artUses: 0,
		found: Object.fromEntries(RULE_KINDS.map((kind) => [kind, []])),
	};
};

const create = (context) => {
	const scope = scopeOf(context);
	const importListener = onImport(scope);
	const classNameListener = onClassName(scope);
	return {
		ImportDeclaration: importListener,
		ImportExpression: importListener,
		ExportNamedDeclaration: importListener,
		ExportAllDeclaration: importListener,
		"JSXAttribute[name.name='className']": classNameListener,
		"ObjectExpression > Property[key.name='className']": classNameListener,
		"Program:exit": (program) => reportAll(context, program, scope),
	};
};

const FILE_LIST = { type: "array", items: { type: "string" } };
const LISTS = ["svgArt", ...RULE_KINDS];

const OPTIONS_SCHEMA = {
	type: "object",
	properties: {
		root: { type: "string" },
		...Object.fromEntries(LISTS.map((name) => [name, FILE_LIST])),
	},
	required: ["root", ...LISTS],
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

const listProblems = (name, files, root) => [
	...files
		.filter((file) => !existsSync(path.join(root, file)))
		.map((file) => `${file} in "${name}" does not exist`),
	...(files.some((file, i) => i > 0 && files[i - 1] >= file)
		? [`"${name}" must be sorted with no repeats`]
		: []),
];

// A deleted or renamed file left in the list would hide nothing and never fail its own lint, so loading the config fails instead
export const checkAllowlist = (allowlist, root) => {
	const problems = LISTS.flatMap((name) =>
		listProblems(name, allowlist[name] ?? [], root),
	);
	if (problems.length > 0) {
		throw new Error(`${ALLOWLIST_FILE}: ${problems.join("; ")}`);
	}
	return allowlist;
};
