import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

// docs/ux-writing.md and docs/glossary.md. Paths are relative to the repo root, where vitest runs
const CATALOG = "src/ui/copy.json";
const GLOSSARY = "docs/glossary.md";
const MAX_TIP_WORDS = 15;
const FILLER = [
	/this (metric|chart|table|value) shows/i,
	/here you can see/i,
	/based on various factors/i,
	/\bgain (valuable )?insights?\b/i,
];
const PLAYER_PRONOUN = /\b(he|his|him|she|her)\b/i;
const PLACEHOLDER = /{{[^}]*}}/g;
const NEVER_HEADER = "never call it";
const TERM_HEADER = "term";
const NO_SYNONYMS = "none";
const EXACT_PHRASE = /^`(.+)`$/;
const REGEX_SPECIALS = /[$()*+.?[\\\]^{|}]/g;
const MIN_BANNED_PHRASES = 100;
// Rule 12 and the generic voice rules of docs/ux-writing.md
const GENERIC_BANNED: readonly { name: string; pattern: RegExp }[] = [
	{ name: "N/A", pattern: /\bn\/a\b/i },
	{ name: "Oops", pattern: /\boops\b/i },
	{ name: "Something went wrong", pattern: /something went wrong/i },
	{
		name: "Unknown for a scouted value",
		pattern: /\bunknown (ability|overall|potential|rating|grade|role)\b/i,
	},
];

type Entry = { path: string; text: string };

const entries = (node: unknown, path = ""): Entry[] =>
	typeof node === "string"
		? [{ path, text: node }]
		: Object.entries(node as Record<string, unknown>).flatMap(([key, value]) =>
				entries(value, path ? `${path}.${key}` : key),
			);

const SOURCE_ROOTS = ["src", "packages", "tools"];
const SOURCE_FILE = /\.tsx?$/;
const TEST_FILE = /\.test(\.browser)?\.tsx?$/;
const CHAIN = String.raw`(?:\s*\??\.\s*[$A-Z_a-z][\w$]*)+`;
// copy.a.b.c, also when the chain breaks across lines or uses optional chaining. A read of copy.a.b counts for every key under it, which covers copy.a.b[key] and objects spread whole
const COPY_CHAIN = new RegExp(String.raw`\b(?:copy|catalog)(${CHAIN})`, "g");
// const TEXT = copy.a.b; and then TEXT.c reads a.b.c. An alias that is also used bare, as in TEXT[key] or ...TEXT, reads all of a.b
const COPY_ALIAS = new RegExp(
	String.raw`\b(?:const|let)\s+(\w+)\s*=\s*(?:copy|catalog)(${CHAIN})\s*;`,
	"g",
);
// Paths, or the start of paths, that code reads some way the chain does not show, such as through a destructured copy.a. Every entry needs a reason next to it
const READ_ANOTHER_WAY: readonly string[] = [];

const sourceFiles = (dir: string): string[] =>
	readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			return entry.name === "node_modules" ? [] : sourceFiles(full);
		}
		return SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)
			? [full]
			: [];
	});

const chainPath = (chain: string) => chain.replace(/[\s?]/g, "").slice(1);

const aliasReads = (text: string, name: string, base: string) => {
	const member = new RegExp(String.raw`\b${name}(${CHAIN})`, "g");
	const reads = [...text.matchAll(member)].map(
		(m) => `${base}.${chainPath(m[1]!)}`,
	);
	const bare = new RegExp(String.raw`\b${name}\b(?!\s*\??\.)`, "g");
	// The declaration is one bare mention
	return [...text.matchAll(bare)].length > 1 ? [...reads, base] : reads;
};

const readsIn = (text: string) => {
	const direct = [...text.replace(COPY_ALIAS, "").matchAll(COPY_CHAIN)].map(
		(m) => chainPath(m[1]!),
	);
	const viaAlias = [...text.matchAll(COPY_ALIAS)].flatMap((m) =>
		aliasReads(text, m[1]!, chainPath(m[2]!)),
	);
	return [...direct, ...viaAlias];
};

const readChains = () =>
	new Set(
		SOURCE_ROOTS.flatMap(sourceFiles).flatMap((file) =>
			readsIn(readFileSync(file, "utf8")),
		),
	);

// A list is read through its methods, as in copy.a.b.map(...), so a chain that continues past the list's own path reads its items
const ARRAY_ITEM = /\.\d+$/;

const isRead = (keyPath: string, chains: Set<string>) => {
	const parts = keyPath.split(".");
	const readOnTheWay = parts.some((_, i) => {
		const prefix = parts.slice(0, i + 1).join(".");
		return chains.has(prefix) || READ_ANOTHER_WAY.includes(prefix);
	});
	const listPath = keyPath.replace(ARRAY_ITEM, "");
	return (
		readOnTheWay ||
		(listPath !== keyPath &&
			[...chains].some((chain) => chain.startsWith(`${listPath}.`)))
	);
};

type Banned = { term: string; phrase: string; pattern: RegExp };
type Table = { head: string[]; rows: string[][] };

const tableCells = (line: string) =>
	line
		.trim()
		.replace(/^\||\|$/g, "")
		.split("|")
		.map((cell) => cell.trim());

const isDivider = (cells: string[]) => cells.every((c) => /^:?-+:?$/.test(c));

const markdownTables = (text: string): Table[] =>
	text.split("\n").reduce<Table[]>(
		(tables, line) => {
			if (!line.trim().startsWith("|")) {
				return tables.at(-1)?.head.length
					? [...tables, { head: [], rows: [] }]
					: tables;
			}
			const cells = tableCells(line);
			const current = tables.at(-1);
			if (!current || isDivider(cells)) {
				return tables;
			}
			if (current.head.length === 0) {
				return [
					...tables.slice(0, -1),
					{ head: cells.map((c) => c.toLowerCase()), rows: [] },
				];
			}
			return [
				...tables.slice(0, -1),
				{ ...current, rows: [...current.rows, cells] },
			];
		},
		[{ head: [], rows: [] }],
	);

const phrasePattern = (phrase: string) => {
	const exact = EXACT_PHRASE.exec(phrase);
	const source = (exact?.[1] ?? phrase).replace(
		REGEX_SPECIALS,
		String.raw`\$&`,
	);
	return new RegExp(
		String.raw`(?<![\p{L}\p{N}_])${source}(?![\p{L}\p{N}_])`,
		exact ? "u" : "iu",
	);
};

const bannedIn = ({ head, rows }: Table): Banned[] => {
	const never = head.indexOf(NEVER_HEADER);
	const term = head.indexOf(TERM_HEADER);
	if (never < 0 || term < 0) {
		return [];
	}
	return rows.flatMap((cells) =>
		(cells[never] ?? "")
			.split(",")
			.map((phrase) => phrase.trim())
			.filter((phrase) => phrase && phrase.toLowerCase() !== NO_SYNONYMS)
			.map((phrase) => ({
				term: cells[term] ?? "",
				phrase,
				pattern: phrasePattern(phrase),
			})),
	);
};

const glossaryTables = markdownTables(readFileSync(GLOSSARY, "utf8"));
const banned = glossaryTables.flatMap(bannedIn);
const glossaryTerms = glossaryTables.flatMap(({ head, rows }) =>
	head.includes(NEVER_HEADER) ? rows.map((cells) => cells[0] ?? "") : [],
);

const catalog = entries(JSON.parse(readFileSync(CATALOG, "utf8")));
const visible = ({ text }: Entry) => text.replace(PLACEHOLDER, " ");
const isTip = ({ path }: Entry) => /(^|\.)tip$|Tip$/.test(path);
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
const show = (list: Entry[]) => list.map((e) => `${e.path}: ${e.text}`);

describe("copy catalog", () => {
	const tips = catalog.filter(isTip);

	test("tooltips stay within the word limit", () => {
		expect(show(tips.filter((e) => words(e.text) > MAX_TIP_WORDS))).toEqual([]);
	});

	test("tooltips carry no final period", () => {
		expect(show(tips.filter((e) => e.text.trimEnd().endsWith(".")))).toEqual(
			[],
		);
	});

	test("no filler phrases", () => {
		const filler = catalog.filter((e) => FILLER.some((re) => re.test(e.text)));
		expect(show(filler)).toEqual([]);
	});

	test("no generic banned phrases", () => {
		const hits = GENERIC_BANNED.flatMap(({ name, pattern }) =>
			catalog
				.filter((e) => pattern.test(visible(e)))
				.map((e) => `${name} in ${e.path}`),
		);
		expect(hits).toEqual([]);
	});

	test("players are never he or she", () => {
		expect(show(catalog.filter((e) => PLAYER_PRONOUN.test(e.text)))).toEqual(
			[],
		);
	});

	test("every key is read by the code, so unused wording does not pile up", () => {
		const chains = readChains();
		expect(
			catalog.map((e) => e.path).filter((key) => !isRead(key, chains)),
		).toEqual([]);
	});

	test("every glossary term lists its banned synonyms", () => {
		expect(banned.length).toBeGreaterThanOrEqual(MIN_BANNED_PHRASES);
	});

	test("banned synonyms never appear in the catalog", () => {
		const hits = banned.flatMap(({ term, phrase, pattern }) =>
			catalog
				.filter((e) => pattern.test(visible(e)))
				.map((e) => `"${phrase}" (use ${term}) in ${e.path}: ${e.text}`),
		);
		expect(hits).toEqual([]);
	});

	test("a glossary term is never banned in another row", () => {
		const clashes = banned.filter(({ term, phrase }) =>
			glossaryTerms.some(
				(name) => name !== term && phrasePattern(phrase).test(name),
			),
		);
		expect(clashes.map(({ term, phrase }) => `${term} bans ${phrase}`)).toEqual(
			[],
		);
	});
});
