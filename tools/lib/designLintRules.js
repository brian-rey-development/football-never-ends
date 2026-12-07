// The design rules of docs/design.md that a linter can see in JSX. A screen renders one archetype layout, a Panel never sits inside another Panel, a disabled button says why, and a table row's action is never a primary. Violations already in the code are listed per rule and file with a count in tools/design-allowlist.json. A file over its count fails, and so does a file under it, so the list can only shrink. Plain JS so eslint.config.js can import it.
import { existsSync } from "node:fs";
import path from "node:path";

export const DESIGN_ALLOWLIST_FILE = "tools/design-allowlist.json";
const SEE = "See docs/design.md.";
const VIEWS = "src/ui/views/";
const ENTRY_FILE = /^src\/ui\/views\/[^/]+\/index\.tsx$/;

const LAYOUTS = new Set([
	"OverviewLayout",
	"ExplorerLayout",
	"WorkspaceLayout",
	"ProfileLayout",
	"AnalyticsLayout",
	"DecisionFlowLayout",
]);
const PANELS = new Set(["Panel", "WorkspacePane"]);
const REASONED_BUTTONS = new Set(["IconButton", "TextButton"]);

const elementName = (opening) =>
	opening.name.type === "JSXIdentifier" ? opening.name.name : "";

const hasAttribute = (opening, name) =>
	opening.attributes.some(
		(attribute) =>
			attribute.type === "JSXAttribute" && attribute.name.name === name,
	);

const relativeFile = (filename, root) =>
	path.relative(root, filename).split(path.sep).join("/");

const archetypeFinding = (file, layouts, program) => {
	if (ENTRY_FILE.test(file) && layouts.length !== 1) {
		return [
			{
				node: program,
				message: `A screen renders exactly one archetype layout from @fne/ui, and ${file} renders ${layouts.length}. ${SEE}`,
			},
		];
	}
	if (file.startsWith(VIEWS) && layouts.length > 1) {
		return [
			{
				node: layouts[1],
				message: `${file} renders ${layouts.length} archetype layouts. A screen is one archetype, so split the other layouts into their own screens. ${SEE}`,
			},
		];
	}
	return [];
};

const oneArchetype = () => {
	const layouts = [];
	return {
		listeners: {
			JSXOpeningElement: (node) => {
				if (LAYOUTS.has(elementName(node))) {
					layouts.push(node);
				}
			},
		},
		findings: (file, program) => archetypeFinding(file, layouts, program),
	};
};

const NESTED_MESSAGE = `A Panel inside a Panel doubles the border and the title. Lay the content out in the parent Panel, or make the inner part a plain section. ${SEE}`;

const insidePanel = (context, node) =>
	context.sourceCode
		.getAncestors(node.parent)
		.some(
			(ancestor) =>
				ancestor.type === "JSXElement" &&
				PANELS.has(elementName(ancestor.openingElement)),
		);

const noNestedPanel = (context) => {
	const nested = [];
	return {
		listeners: {
			JSXOpeningElement: (node) => {
				if (PANELS.has(elementName(node)) && insidePanel(context, node)) {
					nested.push({ node, message: NESTED_MESSAGE });
				}
			},
		},
		findings: () => nested,
	};
};

const NATIVE_MESSAGE = `A disabled native button never says why. Use Button from @fne/ui with a reason. ${SEE}`;
const REASONED_MESSAGE = `A disabled IconButton or TextButton must say why. Give it a reason. ${SEE}`;

const disabledFinding = (node) => {
	const name = elementName(node);
	if (!hasAttribute(node, "disabled")) {
		return [];
	}
	if (name === "button") {
		return [{ node, message: NATIVE_MESSAGE }];
	}
	return REASONED_BUTTONS.has(name) && !hasAttribute(node, "reason")
		? [{ node, message: REASONED_MESSAGE }]
		: [];
};

const disabledNeedsReason = () => {
	const found = [];
	return {
		listeners: {
			JSXOpeningElement: (node) => found.push(...disabledFinding(node)),
		},
		findings: () => found,
	};
};

const ROW_ACTION_MESSAGE = `A row action is a quiet button in the last column, and a page has one primary action at most, so a table cell never holds a primary. ${SEE}`;
const COLUMNS_FILE = /(^|\/)columns\.tsx$/;

const isPrimaryVariant = (attribute) =>
	attribute.name.name === "variant" &&
	attribute.value?.type === "Literal" &&
	attribute.value.value === "primary";

const insideCell = (context, node) =>
	context.sourceCode
		.getAncestors(node)
		.some(
			(ancestor) =>
				ancestor.type === "Property" &&
				ancestor.key.type === "Identifier" &&
				ancestor.key.name === "cell",
		);

const quietRowAction = (context) => {
	const found = [];
	const inColumnsFile = COLUMNS_FILE.test(context.filename);
	return {
		listeners: {
			JSXAttribute: (node) => {
				if (
					isPrimaryVariant(node) &&
					(inColumnsFile || insideCell(context, node))
				) {
					found.push({ node, message: ROW_ACTION_MESSAGE });
				}
			},
		},
		findings: () => found,
	};
};

const shrinkMessage = (file, rule, allowed, actual) =>
	`${file} has ${actual} ${rule} violations and ${DESIGN_ALLOWLIST_FILE} lists ${allowed}. Lower or remove it, so the list only shrinks.`;

const overMessage = (rule, allowed, actual) =>
	`This file has ${actual} ${rule} violations and the allowlist lists ${allowed}.`;

const settle = (context, program, scope, found) => {
	const { file, rule } = scope;
	const allowed = scope.options.allowed[file];
	if (allowed === undefined) {
		found.forEach(({ node, message }) => context.report({ node, message }));
	} else if (found.length > allowed) {
		found.forEach(({ node, message }) =>
			context.report({
				node,
				message: `${message} ${overMessage(rule, allowed, found.length)}`,
			}),
		);
	} else if (found.length < allowed) {
		context.report({
			node: program,
			message: shrinkMessage(file, rule, allowed, found.length),
		});
	}
};

const makeRule = (rule, track) => ({
	meta: { type: "problem", schema: [OPTIONS_SCHEMA] },
	create: (context) => {
		const options = context.options[0];
		const file = relativeFile(context.filename, options.root);
		const { listeners, findings } = track(context);
		return {
			...listeners,
			"Program:exit": (program) =>
				settle(
					context,
					program,
					{ file, rule, options },
					findings(file, program),
				),
		};
	},
});

const OPTIONS_SCHEMA = {
	type: "object",
	properties: {
		root: { type: "string" },
		allowed: { type: "object", additionalProperties: { type: "integer" } },
	},
	required: ["root", "allowed"],
	additionalProperties: false,
};

export const DESIGN_RULES = [
	"one-archetype",
	"no-nested-panel",
	"disabled-needs-reason",
	"quiet-row-action",
];

/** @type {import("eslint").ESLint.Plugin} */
export const designPlugin = {
	rules: {
		"one-archetype": makeRule("one-archetype", oneArchetype),
		"no-nested-panel": makeRule("no-nested-panel", noNestedPanel),
		"disabled-needs-reason": makeRule(
			"disabled-needs-reason",
			disabledNeedsReason,
		),
		"quiet-row-action": makeRule("quiet-row-action", quietRowAction),
	},
};

const ruleProblems = (rule, files, root) => [
	...Object.keys(files)
		.filter((file) => !existsSync(path.join(root, file)))
		.map((file) => `${file} in "${rule}" does not exist`),
	...Object.entries(files)
		.filter(([, count]) => !Number.isInteger(count) || count < 1)
		.map(([file]) => `${file} in "${rule}" needs a count of 1 or more`),
	...(Object.keys(files).some((file, i, all) => i > 0 && all[i - 1] >= file)
		? [`"${rule}" must be sorted with no repeats`]
		: []),
];

// A deleted or renamed file left in the list would hide nothing and never fail its own lint, so loading the config fails instead
export const checkDesignAllowlist = (allowlist, root) => {
	const problems = DESIGN_RULES.flatMap((rule) =>
		ruleProblems(rule, allowlist[rule] ?? {}, root),
	);
	if (problems.length > 0) {
		throw new Error(`${DESIGN_ALLOWLIST_FILE}: ${problems.join("; ")}`);
	}
	return Object.fromEntries(
		DESIGN_RULES.map((rule) => [rule, allowlist[rule] ?? {}]),
	);
};
