import ts from "typescript";

export type FileStats = {
	lines: number;
	longFunctions: number;
	hugeFunctions: number;
	anyTypes: number;
	unknownCasts: number;
	tsSuppressions: number;
	eslintDisables: number;
};

export const LONG_FUNCTION_LINES = 20;
export const HUGE_FUNCTION_LINES = 50;

const TS_SUPPRESSION = /(?:\/\/|\/\*)[^\n]*?@ts-(?:expect-error|ignore)\b/g;
const ESLINT_DISABLE = /(?:\/\/|\/\*)[^\n]*?eslint-disable\b/g;

const FUNCTION_KINDS = new Set([
	ts.SyntaxKind.FunctionDeclaration,
	ts.SyntaxKind.MethodDeclaration,
	ts.SyntaxKind.ArrowFunction,
	ts.SyntaxKind.FunctionExpression,
]);

const SCRIPT_KINDS: Record<string, ts.ScriptKind> = {
	".ts": ts.ScriptKind.TS,
	".tsx": ts.ScriptKind.TSX,
	".js": ts.ScriptKind.JS,
	".mjs": ts.ScriptKind.JS,
	".cjs": ts.ScriptKind.JS,
};

const extensionOf = (fileName: string) =>
	fileName.slice(fileName.lastIndexOf("."));

const countMatches = (text: string, pattern: RegExp) =>
	text.match(pattern)?.length ?? 0;

const stripParens = (node: ts.Expression): ts.Expression =>
	ts.isParenthesizedExpression(node) ? stripParens(node.expression) : node;

const isUnknownCast = (node: ts.Node) => {
	if (!ts.isAsExpression(node)) {
		return false;
	}
	const inner = stripParens(node.expression);
	return (
		ts.isAsExpression(inner) && inner.type.kind === ts.SyntaxKind.UnknownKeyword
	);
};

const functionLines = (node: ts.Node, source: ts.SourceFile) => {
	const start = source.getLineAndCharacterOfPosition(node.getStart(source));
	const end = source.getLineAndCharacterOfPosition(node.end);
	return end.line - start.line + 1;
};

const countLines = (text: string) =>
	text.endsWith("\n") ? text.split("\n").length - 1 : text.split("\n").length;

const tally = (stats: FileStats, node: ts.Node, source: ts.SourceFile) => {
	if (node.kind === ts.SyntaxKind.AnyKeyword) {
		stats.anyTypes += 1;
	}
	if (isUnknownCast(node)) {
		stats.unknownCasts += 1;
	}
	if (!FUNCTION_KINDS.has(node.kind)) {
		return;
	}
	const lines = functionLines(node, source);
	stats.longFunctions += lines > LONG_FUNCTION_LINES ? 1 : 0;
	stats.hugeFunctions += lines > HUGE_FUNCTION_LINES ? 1 : 0;
};

const textStats = (text: string): FileStats => ({
	lines: countLines(text),
	longFunctions: 0,
	hugeFunctions: 0,
	anyTypes: 0,
	unknownCasts: 0,
	tsSuppressions: countMatches(text, TS_SUPPRESSION),
	eslintDisables: countMatches(text, ESLINT_DISABLE),
});

const parse = (fileName: string, text: string) =>
	ts.createSourceFile(
		fileName,
		text,
		ts.ScriptTarget.Latest,
		false,
		SCRIPT_KINDS[extensionOf(fileName)] ?? ts.ScriptKind.TS,
	);

export const analyzeSource = (fileName: string, text: string): FileStats => {
	const source = parse(fileName, text);
	const stats = textStats(text);
	const visit = (node: ts.Node) => {
		tally(stats, node, source);
		ts.forEachChild(node, visit);
	};
	visit(source);
	return stats;
};
