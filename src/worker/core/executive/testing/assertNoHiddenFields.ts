import type { GmExecutive } from "../../../../common/executiveTypes.ts";

// Imported by tests only. It walks a view payload and fails on anything that
// would let the player read a GM's traits, archetype, voice or quote frames.

export const HIDDEN_KEYS: readonly string[] = [
	"traits",
	"archetype",
	"voice",
	"tics",
	"ticRate",
	"winNow",
	"pickValue",
	"riskTolerance",
	"capDiscipline",
	"activity",
	"endowment",
	"candor",
	"positional",
	"sentenceParts",
	"formality",
	"bluntness",
	"frameIds",
	"valence",
	"intensity",
	"follow",
	"aftermath",
];

// strings match as a whole value, or inside a longer one when they are structured ids (they hold a dot or underscore), because quote text legitimately uses a tic's words. tokens match as a whole word anywhere. numbers match by equality and inside a string.
export type Sentinels = {
	strings: readonly string[];
	tokens: readonly string[];
	numbers: readonly number[];
};

const MIN_DISTINCTIVE_DECIMALS = 4;

const HIDDEN_KEY_SET = new Set(HIDDEN_KEYS.map((key) => key.toLowerCase()));

// A neutral trait of 0.5 or a clamped 1 would match ids and counts that are not leaks
const isDistinctive = (n: number) => {
	const decimals = String(n).split(".")[1]?.length ?? 0;
	return decimals >= MIN_DISTINCTIVE_DECIMALS;
};

const unique = <T>(values: readonly T[]) => [...new Set(values)];

export const sentinelsFor = (gms: readonly GmExecutive[]): Sentinels => {
	const numbers = gms.flatMap((gm) => [
		...Object.values(gm.traits).flatMap((v) =>
			typeof v === "number" ? [v] : Object.values(v),
		),
		gm.voice.formality,
		gm.voice.bluntness,
		gm.voice.ticRate,
		...gm.memories.flatMap((m) => [m.valence, m.intensity]),
	]);
	return {
		tokens: unique(gms.map((gm) => gm.archetype)),
		strings: unique(
			gms.flatMap((gm) => [
				...gm.voice.tics,
				...gm.quotes.flatMap((quote) => quote.frameIds),
			]),
		),
		numbers: unique(numbers.filter(isDistinctive)),
	};
};

const isStructured = (s: string) => /[._]/.test(s);

const hasToken = (value: string, token: string) =>
	value
		.toLowerCase()
		.split(/[^\da-z]+/)
		.includes(token.toLowerCase());

const stringLeak = (value: string, sentinels: Sentinels) =>
	sentinels.strings.some((s) =>
		isStructured(s)
			? value.toLowerCase().includes(s.toLowerCase())
			: value.toLowerCase() === s.toLowerCase(),
	) ||
	sentinels.tokens.some((token) => hasToken(value, token)) ||
	sentinels.numbers.some((n) => value.includes(String(n)));

const keyLeak = (key: string, sentinels: Sentinels) =>
	HIDDEN_KEY_SET.has(key.toLowerCase()) ||
	sentinels.strings.some((s) => s.toLowerCase() === key.toLowerCase()) ||
	sentinels.tokens.some((token) => token.toLowerCase() === key.toLowerCase());

const leakOf = (value: unknown, sentinels: Sentinels): string | undefined => {
	if (typeof value === "string") {
		return stringLeak(value, sentinels) ? "a hidden string" : undefined;
	}
	if (typeof value === "number") {
		return sentinels.numbers.includes(value) ? "a hidden number" : undefined;
	}
};

const entriesOf = (value: object): [string, unknown][] => {
	if (value instanceof Map) {
		return [...value].map(([k, v]) => [String(k), v]);
	}
	if (value instanceof Set) {
		return [...value].map((v, i) => [`[${i}]`, v]);
	}
	if (Array.isArray(value)) {
		return value.map((v, i) => [`[${i}]`, v]);
	}
	return Object.entries(value);
};

const join = (path: string, key: string) =>
	key.startsWith("[") ? `${path}${key}` : `${path}.${key}`;

const walk = (
	value: unknown,
	path: string,
	sentinels: Sentinels,
	seen: WeakSet<object>,
) => {
	const leak = leakOf(value, sentinels);
	if (leak) {
		throw new Error(`Hidden field leaked at ${path}: ${leak}`);
	}
	if (typeof value !== "object" || value === null || seen.has(value)) {
		return;
	}
	seen.add(value);
	for (const [key, child] of entriesOf(value)) {
		const next = join(path, key);
		if (!key.startsWith("[") && keyLeak(key, sentinels)) {
			throw new Error(`Hidden field leaked at ${next}: a hidden key`);
		}
		walk(child, next, sentinels, seen);
	}
};

export const assertNoHiddenFields = (
	payload: unknown,
	sentinels: Sentinels,
): void => {
	walk(payload, "$", sentinels, new WeakSet());
};
