import { ts } from "ts-morph";

export type Ref = { start: number; end: number; value: string };

const MOCK_OBJECTS = new Set(["vi", "jest"]);
const MOCK_METHODS = new Set([
	"mock",
	"doMock",
	"unmock",
	"doUnmock",
	"importActual",
	"importMock",
	"requireActual",
	"requireMock",
]);

const isStringLike = (
	node: ts.Node | undefined,
): node is ts.StringLiteral | ts.NoSubstitutionTemplateLiteral =>
	node !== undefined &&
	(ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node));

const isModuleCall = (call: ts.CallExpression): boolean => {
	const callee = call.expression;
	if (callee.kind === ts.SyntaxKind.ImportKeyword) {
		return true;
	}
	if (ts.isIdentifier(callee)) {
		return callee.text === "require";
	}
	if (!ts.isPropertyAccessExpression(callee)) {
		return false;
	}
	const owner = callee.expression;
	if (!ts.isIdentifier(owner)) {
		return false;
	}
	if (owner.text === "require") {
		return callee.name.text === "resolve";
	}
	return MOCK_OBJECTS.has(owner.text) && MOCK_METHODS.has(callee.name.text);
};

const isUrlRelativeToModule = (
	node: ts.NewExpression,
	sf: ts.SourceFile,
): boolean => {
	const [, base] = node.arguments ?? [];
	return (
		ts.isIdentifier(node.expression) &&
		node.expression.text === "URL" &&
		base !== undefined &&
		base.getText(sf) === "import.meta.url"
	);
};

const importTypeLiteral = (node: ts.ImportTypeNode): ts.Node | undefined =>
	ts.isLiteralTypeNode(node.argument) ? node.argument.literal : undefined;

const declarationSpecifier = (node: ts.Node): ts.Node | undefined => {
	if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
		return node.moduleSpecifier;
	}
	if (ts.isExternalModuleReference(node)) {
		return node.expression;
	}
	return ts.isImportTypeNode(node) ? importTypeLiteral(node) : undefined;
};

const specifierNode = (
	node: ts.Node,
	sf: ts.SourceFile,
): ts.Node | undefined => {
	const declared = declarationSpecifier(node);
	if (declared !== undefined) {
		return declared;
	}
	if (ts.isCallExpression(node) && isModuleCall(node)) {
		return node.arguments[0];
	}
	if (ts.isNewExpression(node) && isUrlRelativeToModule(node, sf)) {
		return node.arguments?.[0];
	}
	return undefined;
};

export const findTsRefs = (sf: ts.SourceFile): Ref[] => {
	const refs: Ref[] = [];
	const visit = (node: ts.Node): void => {
		const literal = specifierNode(node, sf);
		if (isStringLike(literal)) {
			refs.push({
				start: literal.getStart(sf) + 1,
				end: literal.getEnd() - 1,
				value: literal.text,
			});
		}
		ts.forEachChild(node, visit);
	};
	visit(sf);
	return refs;
};

const SCSS_RULE = /@(?:use|import|forward)\s+((?:["'][^"']+["']\s*,?\s*)+)/g;
const SCSS_QUOTED = /["']([^"']+)["']/g;

export const findScssRefs = (text: string): Ref[] => {
	const refs: Ref[] = [];
	for (const rule of text.matchAll(SCSS_RULE)) {
		const listStart = (rule.index ?? 0) + rule[0].indexOf(rule[1] ?? "");
		for (const quoted of (rule[1] ?? "").matchAll(SCSS_QUOTED)) {
			const value = quoted[1] ?? "";
			const start = listStart + (quoted.index ?? 0) + 1;
			refs.push({ start, end: start + value.length, value });
		}
	}
	return refs;
};
