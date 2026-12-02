import {
	AFTERMATH_FACTS,
	FRAME_ARCHETYPES,
	FRAME_REQUIREMENTS,
	OCCASION_FACTS,
	OCCASION_INTENTS,
	QUOTE_OCCASIONS,
	QUOTE_TOPICS,
	type QuoteFactKey,
	type QuoteFrame,
	type QuoteIntent,
} from "../../src/worker/core/executive/text/quotes/frames/schema.ts";
import {
	expandFrame,
	lintFrame,
	lintQuote,
} from "../../src/worker/core/executive/text/quotes/lint.ts";
import { contractRowIssues, variants } from "./frameContract.ts";

type Occasion = (typeof QUOTE_OCCASIONS)[number];

export type Pool = { occasion: Occasion | "any"; intent: QuoteIntent };

type Row = Record<string, unknown>;

const ROW_KEYS: ReadonlySet<string> = new Set([
	"part",
	"candid",
	"register",
	"bluntness",
	"lean",
	"tone",
	"topic",
	"shape",
	"joint",
	"requires",
	"joke",
	"text",
]);
const OVERRIDE_KEYS: ReadonlySet<string> = new Set([
	...ROW_KEYS,
	"drop",
	"allowRound",
]);
const ROUND_SLOT = /{a?round}/i;
const PARTS = ["lead", "body", "close"];
const REGISTERS = ["plain", "formal"];
const BLUNTNESS = ["blunt", "diplomatic"];
const TONES = ["warm", "neutral", "cold"];
const SHAPES = { one: 1, two: 2 } as const;
// Each label names a family of connectors, so "when" covers the other time
// joints and "which" the relative and complement clauses.
const JOINT_PATTERNS: Record<string, RegExp> = {
	and: /\band\b/i,
	but: /\bbut\b/i,
	because: /\b(?:because|since)\b/i,
	so: /\bso\b/i,
	which: /\b(?:which|who|whose|that)\b/i,
	when: /\b(?:when|by the time|once|until|before|after)\b/i,
	if: /\b(?:if|whether|unless)\b/i,
	restart: /\b(\w+(?: \w+){0,2}), \1\b/i,
	selfCorrection:
		/\b(?:well|or rather|actually|i mean|or at least|at least|though)\b|\bnot (?:all|the whole|quite)\b|\b(\w{4,}) [^,.]+, \1 /i,
	aside: /, [^,.]+, |, [^,.]{1,24}[!.?]/,
};
const TONED_INTENTS: readonly QuoteIntent[] = ["aboutPartner", "aftermath"];
const SLOT = /{(\w+)}/g;
const SENTENCE_END = /[!.?]+(?:\s+|$)/;
const SAMPLE_VALUES: Partial<Record<string, string>> = {
	playerName: "Sam Okafor",
	positionName: "offensive lineman",
	positionRoom: "offensive line",
	aftermath: "the knee injury",
};
const SAMPLE_WORD = "Okafor";
const NO_FACT = "noFact";
const TEXT_RULES: readonly [RegExp, string][] = [
	[/(?<!\byou )\bguys?\b/i, "a literal guy or guys, use {guys}"],
	[
		/\b(?:a|an|at)\s+{position(?:name|room)}/i,
		"an article or at before a position slot",
	],
];

const SITES: Record<Occasion | "any", string> = {
	tradeCompleted: "trade",
	draftNight: "draft",
	tradeDeadline: "deadline",
	seasonEnd: "season",
	signing: "signing",
	any: "any",
};

const INTENT_IDS: Record<QuoteIntent, string> = {
	justifyPrice: "justify",
	praisePlayer: "praise",
	talkPlan: "plan",
	dodge: "dodge",
	lockerRoom: "locker",
	aboutPartner: "partner",
	aftermath: "aftermath",
};

const includes = (list: readonly string[], value: unknown) =>
	typeof value === "string" && list.includes(value);

const isPool = (occasion: string, intent: string) =>
	(occasion === "any" && intent === "aftermath") ||
	(occasion === "tradeCompleted" && intent === "aboutPartner") ||
	(includes(QUOTE_OCCASIONS, occasion) && includes(OCCASION_INTENTS, intent));

export const poolOf = (fileName: string): Pool => {
	const [occasion = "", intent = ""] = fileName
		.replace(/\.json$/, "")
		.split("-");
	if (!isPool(occasion, intent)) {
		throw new Error(
			`${fileName} names no pool, expected <occasion>-<intent>.json`,
		);
	}
	return {
		occasion: occasion as Pool["occasion"],
		intent: intent as QuoteIntent,
	};
};

export const poolModulePath = (pool: Pool) =>
	`${SITES[pool.occasion]}/${pool.intent}.ts`;

const allowedSlots = (pool: Pool): ReadonlySet<string> =>
	new Set<string>(
		pool.intent === "aftermath"
			? AFTERMATH_FACTS
			: OCCASION_FACTS[pool.occasion as Occasion],
	);

const sampleFacts = (text: string) =>
	Object.fromEntries(
		[...text.matchAll(SLOT)].map((m) => [
			m[1],
			SAMPLE_VALUES[m[1]!] ?? SAMPLE_WORD,
		]),
	) as Partial<Record<QuoteFactKey, string>>;

const lintIssues = (text: string) => [
	...lintFrame(text),
	...variants(text).flatMap((variant) =>
		lintQuote(
			expandFrame(variant, (options) => options[0]!, sampleFacts(variant)),
			[],
		).filter((issue) => issue !== NO_FACT),
	),
];

const sentenceCount = (text: string) =>
	text.split(SENTENCE_END).filter((sentence) => sentence.trim() !== "").length;

const slotIssues = (text: string, pool: Pool) => {
	const allowed = allowedSlots(pool);
	return [...text.matchAll(SLOT)]
		.map((m) => m[1]!)
		.filter((slot) => !allowed.has(slot))
		.map((slot) => `slot {${slot}} is not supplied`);
};

const shapeIssues = (text: string, shape: unknown) => {
	if (shape !== "one" && shape !== "two") {
		return ["shape must be one or two"];
	}
	const count = sentenceCount(text);
	return count === SHAPES[shape]
		? []
		: [`shape ${shape} but the text has ${count} sentences`];
};

const labelIssues = (text: string, row: Row) => {
	const joint = row["joint"];
	return [
		...shapeIssues(text, row["shape"]),
		...(typeof joint === "string" && JOINT_PATTERNS[joint]?.test(text)
			? []
			: [`joint ${String(joint)} is not in the text`]),
	];
};

// Trade talk's round is the pick sent away. Draft night's round is the pick
// made, and other occasions have no round, so anywhere else a pick
// requirement gates on the wrong fact or none, aftermath pools included.
const TRADE_ONLY: ReadonlySet<string> = new Set(["pickSent", "earlyPick"]);

const tradeOnlyIssues = (row: Row, pool: Pool) =>
	pool.occasion !== "tradeCompleted" && Array.isArray(row["requires"])
		? row["requires"]
				.filter((name) => TRADE_ONLY.has(String(name)))
				.map((name) => `requires ${String(name)} is trade-only`)
		: [];

// A round named in trade talk reads as the price, and a seventh-rounder sold
// as a franchise cost is wrong, so the row needs earlyPick unless its sidecar
// says why any round reads right (allowRound).
const roundIssues = (text: string, row: Row, pool: Pool, allowRound: boolean) =>
	pool.occasion === "tradeCompleted" &&
	ROUND_SLOT.test(text) &&
	!allowRound &&
	!(Array.isArray(row["requires"]) && row["requires"].includes("earlyPick"))
		? ["names the round without earlyPick, tag it or set allowRound"]
		: [];

const listIssues = (row: Row) => {
	const lean = row["lean"] ?? [];
	const requires = row["requires"] ?? [];
	return [
		...(Array.isArray(lean) &&
		lean.every((name) => includes(FRAME_ARCHETYPES, name))
			? []
			: ["lean must list archetypes"]),
		...(Array.isArray(requires) &&
		requires.every((name) => includes(FRAME_REQUIREMENTS, name))
			? []
			: ["requires must list known requirements"]),
	];
};

const voiceIssues = (row: Row) => [
	...(includes(PARTS, row["part"]) ? [] : ["part must be lead, body or close"]),
	...(typeof row["candid"] === "boolean" ? [] : ["candid is missing"]),
	...(includes(REGISTERS, row["register"])
		? []
		: ["register must be plain or formal"]),
	...(row["bluntness"] === undefined || includes(BLUNTNESS, row["bluntness"])
		? []
		: ["bluntness must be blunt or diplomatic"]),
];

const tagIssues = (row: Row, pool: Pool) => {
	const toned = TONED_INTENTS.includes(pool.intent);
	return [
		...voiceIssues(row),
		...(toned === includes(TONES, row["tone"])
			? []
			: [
					toned ? "tone is missing" : "tone outside aboutPartner and aftermath",
				]),
		...(includes(QUOTE_TOPICS, row["topic"])
			? []
			: ["topic is missing or unknown"]),
		...(row["joke"] === undefined || typeof row["joke"] === "boolean"
			? []
			: ["joke must be a boolean"]),
	];
};

const textIssues = (text: string) => [
	...lintIssues(text).map((issue) => `lint ${issue}`),
	...TEXT_RULES.filter(([pattern]) =>
		pattern.test(text.replaceAll("{guys}", "")),
	).map(([, issue]) => issue),
];

export const rowIssues = (
	row: Row,
	pool: Pool,
	allowRound = false,
): string[] => {
	const unknown = Object.keys(row).filter((key) => !ROW_KEYS.has(key));
	const text = row["text"];
	if (typeof text !== "string") {
		return ["text is missing"];
	}
	return [
		...unknown.map((key) => `unknown key ${key}`),
		...tagIssues(row, pool),
		...listIssues(row),
		...tradeOnlyIssues(row, pool),
		...roundIssues(text, row, pool, allowRound),
		...labelIssues(text, row),
		...slotIssues(text, pool),
		...textIssues(text),
		...contractRowIssues(row, text, pool),
	];
};

const asRecord = (value: unknown, what: string): Row => {
	if (typeof value !== "object" || value === null || Array.isArray(value)) {
		throw new Error(`${what} must be an object`);
	}
	return value as Row;
};

// Hashes code points, not UTF-16 units, and its keys are stored in the committed override JSON, so it cannot switch to the kernel fnv1a
const FNV_OFFSET = 0x81_1c_9d_c5;
const FNV_PRIME = 0x01_00_01_93;
const HASH_RADIX = 36;
const HASH_CHARS = 4;

const shortHash = (text: string) => {
	let hash = FNV_OFFSET;
	for (const char of text) {
		hash = Math.imul(hash ^ char.codePointAt(0)!, FNV_PRIME) >>> 0;
	}
	return hash.toString(HASH_RADIX).padStart(HASH_CHARS, "0").slice(-HASH_CHARS);
};

const textOf = (row: Row) =>
	typeof row["text"] === "string" ? row["text"] : "";

// An override names its row by the hash of the row's batch text, the same
// hash that ends its id, so reordering or dropping rows in a regenerated
// batch can never point an override at the wrong line.
export const rowKey = (row: unknown) => shortHash(textOf(asRecord(row, "row")));

const checkedOverride = (overrides: Row, key: string) => {
	const override = asRecord(overrides[key] ?? {}, `override ${key}`);
	const unknown = Object.keys(override).filter((k) => !OVERRIDE_KEYS.has(k));
	if (unknown.length > 0) {
		throw new Error(`override ${key} has unknown keys ${unknown.join(", ")}`);
	}
	return override;
};

type Merged = { index: number; row: Row; source: string; allowRound: boolean };

const mergeRow = (row: unknown, index: number, overrides: Row) => {
	const original = asRecord(row, `row ${index}`);
	const { drop, allowRound, ...fields } = checkedOverride(
		overrides,
		rowKey(original),
	);
	const merged: Merged = {
		index,
		row: { ...original, ...fields },
		source: textOf(original),
		allowRound: allowRound === true,
	};
	return drop === true ? [] : [merged];
};

const mergeOverrides = (rows: readonly unknown[], overrides: Row) =>
	rows.flatMap((row, index) => mergeRow(row, index, overrides));

const checkRowKeys = (rows: readonly unknown[], overrides: Row) => {
	const keys = rows.map(rowKey);
	keys.forEach((key, index) => {
		const first = keys.indexOf(key);
		if (first !== index) {
			throw new Error(`row ${index} repeats row ${first}`);
		}
	});
	const stray = Object.keys(overrides).filter((key) => !keys.includes(key));
	if (stray.length > 0) {
		throw new Error(
			`overrides name rows that do not exist: ${stray.join(", ")}`,
		);
	}
};

const hasLead = (rows: readonly Merged[], candid: boolean) =>
	rows.some(({ row }) => row["part"] === "lead" && row["candid"] === candid);

// A pool with no guarded lead hands every guarded GM a candid answer, or the
// reverse, so both voices must be able to open.
const poolIssues = (rows: readonly Merged[]) =>
	rows.length === 0
		? ["the batch is empty"]
		: [
				...(hasLead(rows, true) ? [] : ["the pool has no candid lead"]),
				...(hasLead(rows, false) ? [] : ["the pool has no guarded lead"]),
			];

const validRows = (batch: unknown, overrides: Row, pool: Pool) => {
	if (!Array.isArray(batch)) {
		throw new Error("a batch must be a JSON array");
	}
	checkRowKeys(batch, overrides);
	const merged = mergeOverrides(batch, overrides);
	const problems = [
		...merged.flatMap(({ index, row, allowRound }) =>
			rowIssues(row, pool, allowRound).map((issue) => `row ${index}: ${issue}`),
		),
		...poolIssues(merged),
	];
	if (problems.length > 0) {
		throw new Error(`batch rejected\n${problems.join("\n")}`);
	}
	return merged;
};

const idStem = (pool: Pool, row: Row) => {
	const candor = row["candid"] === true ? "candid" : "guarded";
	const site =
		pool.intent === "aftermath"
			? "aftermath"
			: `${SITES[pool.occasion]}.${INTENT_IDS[pool.intent]}`;
	const tone = typeof row["tone"] === "string" ? `.${row["tone"]}` : "";
	return `${site}${tone}.${candor}.${String(row["part"])}`;
};

// The id hashes the row's text as ChatGPT wrote it, so dropping or reordering
// rows and rewriting one in the overrides keep every id, and usage stored
// against an id survives a re-import.
const withIds = (rows: readonly Merged[], pool: Pool) => {
	const seen = new Set<string>();
	return rows.map(({ row, source, index, allowRound }) => {
		const id = `${idStem(pool, row)}.${shortHash(source)}`;
		if (seen.has(id)) {
			throw new Error(`row ${index}: id ${id} collides, reword the row`);
		}
		seen.add(id);
		return { id, row, allowRound };
	});
};

const occasionsOf = (pool: Pool): QuoteFrame["occasions"] =>
	pool.occasion === "any" ? [...QUOTE_OCCASIONS] : [pool.occasion];

const nonEmpty = <T>(list: unknown): T[] | undefined =>
	Array.isArray(list) && list.length > 0 ? (list as T[]) : undefined;

const optionalFields = (row: Row): Partial<QuoteFrame> => {
	const lean = nonEmpty<NonNullable<QuoteFrame["lean"]>[number]>(row["lean"]);
	return {
		...(lean === undefined ? {} : { lean }),
		...(row["bluntness"] === undefined
			? {}
			: { bluntness: row["bluntness"] as QuoteFrame["bluntness"] }),
		...(row["tone"] === undefined
			? {}
			: { tone: row["tone"] as QuoteFrame["tone"] }),
	};
};

const frameFields = (row: Row, pool: Pool) => ({
	occasions: occasionsOf(pool),
	intent: pool.intent,
	candid: row["candid"] === true,
	register: row["register"] as QuoteFrame["register"],
	part: row["part"] as QuoteFrame["part"],
	text: row["text"] as string,
	...optionalFields(row),
	topic: row["topic"] as QuoteFrame["topic"],
});

const flags = (row: Row, allowRound: boolean) => ({
	...(row["joke"] === true ? { joke: true as const } : {}),
	...(allowRound ? { allowRound: true as const } : {}),
	imported: true as const,
});

const toFrame = (
	id: string,
	row: Row,
	pool: Pool,
	allowRound: boolean,
): QuoteFrame => {
	const requires = nonEmpty<NonNullable<QuoteFrame["requires"]>[number]>(
		row["requires"],
	);
	return {
		id,
		...frameFields(row, pool),
		...(requires === undefined ? {} : { requires }),
		...flags(row, allowRound),
	};
};

export const importBatch = (
	batch: unknown,
	overrides: unknown,
	pool: Pool,
): QuoteFrame[] =>
	withIds(
		validRows(batch, asRecord(overrides ?? {}, "overrides"), pool),
		pool,
	).map(({ id, row, allowRound }) => toFrame(id, row, pool, allowRound));

const field = (key: string, value: unknown) =>
	`\t\t${key}: ${JSON.stringify(value)},\n`;

const renderFrame = (frame: QuoteFrame) =>
	`\t{\n${Object.entries(frame)
		.map(([key, value]) => field(key, value))
		.join("")}\t},\n`;

export const renderPoolModule = (
	frames: readonly QuoteFrame[],
	source: string,
) =>
	`import type { QuoteFrame } from "../schema.ts";\n\n` +
	`// Generated by tools/executive/importFrames.ts from ${source}.\n` +
	`// Change the batch or its overrides and import it again instead of editing\n` +
	`// this file.\n` +
	`export const FRAMES: readonly QuoteFrame[] = [\n${frames.map(renderFrame).join("")}];\n`;

export { poolContractIssues } from "./frameContract.ts";
