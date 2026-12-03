import { METRICS } from "./metrics.ts";
import { PLAYER_STATS } from "./players.ts";
import type { Dispersion, Measurement, Stability, Targets } from "./types.ts";

type Raw = Record<string, unknown>;

const isRecord = (v: unknown): v is Raw =>
	typeof v === "object" && v !== null && !Array.isArray(v);

const fail = (where: string, expected: string): never => {
	throw new Error(
		`targets.json is invalid at ${where}, expected ${expected}. Rerun build-targets.ts`,
	);
};

const record = (v: unknown, where: string): Raw =>
	isRecord(v) ? v : fail(where, "an object");

const num = (v: unknown, where: string): number =>
	typeof v === "number" && Number.isFinite(v) ? v : fail(where, "a number");

const numOrNull = (v: unknown, where: string): number | null =>
	v === null ? null : num(v, where);

const text = (v: unknown, where: string): string =>
	typeof v === "string" ? v : fail(where, "a string");

const measurement = (v: unknown, where: string): Measurement => {
	const raw = record(v, where);
	const base = {
		value: numOrNull(raw["value"], `${where}.value`),
		n: num(raw["n"], `${where}.n`),
	};
	return raw["se"] === undefined
		? base
		: { ...base, se: num(raw["se"], `${where}.se`) };
};

const dispersion = (v: unknown, where: string): Dispersion => {
	const raw = record(v, where);
	return {
		n: num(raw["n"], `${where}.n`),
		mean: numOrNull(raw["mean"], `${where}.mean`),
		sd: numOrNull(raw["sd"], `${where}.sd`),
		p10: numOrNull(raw["p10"], `${where}.p10`),
		p90: numOrNull(raw["p90"], `${where}.p90`),
	};
};

const stability = (v: unknown, where: string): Stability => {
	const raw = record(v, where);
	return {
		r: numOrNull(raw["r"], `${where}.r`),
		n: num(raw["n"], `${where}.n`),
	};
};

const parseEntries = <T>(
	v: unknown,
	where: string,
	ids: readonly string[],
	parse: (item: unknown, at: string) => T,
): Record<string, T> => {
	const raw = record(v, where);
	return Object.fromEntries(
		ids.map((id) => [id, parse(raw[id], `${where}.${id}`)]),
	);
};

const parseSample = (v: unknown): Targets["sample"] => {
	const raw = record(v, "sample");
	return {
		games: num(raw["games"], "sample.games"),
		teamGames: num(raw["teamGames"], "sample.teamGames"),
		scrimmagePlays: num(raw["scrimmagePlays"], "sample.scrimmagePlays"),
		fourthDowns: num(raw["fourthDowns"], "sample.fourthDowns"),
	};
};

const parseSeasons = (v: unknown): number[] =>
	Array.isArray(v)
		? v.map((s, i) => num(s, `seasons[${i}]`))
		: fail("seasons", "an array");

export const parseTargets = (json: unknown): Targets => {
	const raw = record(json, "the file");
	const statIds = PLAYER_STATS.map((s) => s.id);
	return {
		seasons: parseSeasons(raw["seasons"]),
		source: text(raw["source"], "source"),
		sample: parseSample(raw["sample"]),
		metrics: parseEntries(
			raw["metrics"],
			"metrics",
			METRICS.map((m) => m.id),
			measurement,
		),
		dispersion: parseEntries(
			raw["dispersion"],
			"dispersion",
			statIds,
			dispersion,
		),
		stability: parseEntries(raw["stability"], "stability", statIds, stability),
	};
};
