import { readFileSync } from "node:fs";
import type { StyleTargets } from "./collegeStyle.ts";
import type { DraftTargets } from "./draftTargets.ts";

type Window = { first: number; last: number };

export type Targets = {
	seasons: { draft: Window; outcome: Window; prior: Window; college: number[] };
	sources: string[];
	draft: DraftTargets;
	style: StyleTargets;
	styleBySeason: Record<string, StyleTargets>;
};

type Raw = Record<string, unknown>;

const TARGETS_FILE = new URL("./targets.json", import.meta.url);
const DRAFT_ROUNDS = 7;

const fail = (where: string, expected: string): never => {
	throw new Error(
		`targets.json is invalid at ${where}, expected ${expected}. Rerun node analysis/calibration-college/build-targets.ts`,
	);
};

const record = (v: unknown, where: string): Raw =>
	typeof v === "object" && v !== null && !Array.isArray(v)
		? (v as Raw)
		: fail(where, "an object");

const list = (v: unknown, where: string): unknown[] =>
	Array.isArray(v) ? v : fail(where, "a list");

const num = (v: unknown, where: string): number =>
	typeof v === "number" && Number.isFinite(v) ? v : fail(where, "a number");

const positive = (v: unknown, where: string): number =>
	num(v, where) > 0 ? num(v, where) : fail(where, "a number above zero");

const numOrNull = (v: unknown, where: string): number | null =>
	v === null ? null : num(v, where);

const str = (v: unknown, where: string): string =>
	typeof v === "string" ? v : fail(where, "a string");

const fields = <K extends string, T>(
	v: unknown,
	where: string,
	keys: readonly K[],
	parse: (v: unknown, where: string) => T,
) => {
	const raw = record(v, where);
	const entries = keys.map((k) => [k, parse(raw[k], `${where}.${k}`)] as const);
	return Object.fromEntries(entries) as Record<K, T>;
};

const window = (v: unknown, where: string): Window =>
	fields(v, where, ["first", "last"], num);

const seasons = (v: unknown, where: string): Targets["seasons"] => {
	const raw = record(v, where);
	return {
		...fields(raw, where, ["draft", "outcome", "prior"], window),
		college: list(raw["college"], `${where}.college`).map((s, i) =>
			num(s, `${where}.college.${i}`),
		),
	};
};

const ROUND_KEYS = ["round", "n", "startedThree", "neverStarted"] as const;

const outcomes = (v: unknown, where: string) => {
	const rows = list(v, where).map((row, i) =>
		fields(row, `${where}.${i}`, ROUND_KEYS, num),
	);
	return rows.length === DRAFT_ROUNDS
		? rows
		: fail(where, `${DRAFT_ROUNDS} rounds`);
};

const AGE_KEYS = ["21", "22", "23", "24plus"] as const;
const TOP_KEYS = ["top10", "top25", "top50"] as const;
const MIX_KEYS = ["passGame", "frontSeven", "secondary"] as const;
const DRAFT_NUMBERS = [
	"picksPerDraft",
	"outsideTopTierShare",
	"undraftedRookiesPerYear",
] as const;

const orderVsCareer = (v: unknown, where: string) => {
	const raw = record(v, where);
	const byPosition = record(raw["byPosition"], `${where}.byPosition`);
	return {
		all: numOrNull(raw["all"], `${where}.all`),
		byPosition: fields(
			byPosition,
			`${where}.byPosition`,
			Object.keys(byPosition),
			numOrNull,
		),
	};
};

const draft = (v: unknown, where: string): DraftTargets => {
	const raw = record(v, where);
	const mix = `${where}.positionMixPersistence`;
	return {
		...fields(raw, where, DRAFT_NUMBERS, num),
		ageShare: fields(raw["ageShare"], `${where}.ageShare`, AGE_KEYS, num),
		concentration: fields(
			raw["concentration"],
			`${where}.concentration`,
			TOP_KEYS,
			num,
		),
		decadePersistence: numOrNull(
			raw["decadePersistence"],
			`${where}.decadePersistence`,
		),
		positionMixPersistence: {
			...fields(raw["positionMixPersistence"], mix, MIX_KEYS, numOrNull),
			...fields(raw["positionMixPersistence"], mix, ["programs"], num),
		},
		orderVsCareer: orderVsCareer(
			raw["orderVsCareer"],
			`${where}.orderVsCareer`,
		),
		outcomesByRound: outcomes(
			raw["outcomesByRound"],
			`${where}.outcomesByRound`,
		),
	};
};

const STYLE_NUMBERS = [
	"games",
	"conferenceVarianceShare",
	"chanceVarianceShare",
	"playsPerTeamGame",
	"pointsPerTeamGame",
	"pointsPerPlay",
	"teamScoringSd",
] as const;
const PASS_KEYS = ["mean", "sd", "logOddsSd", "min", "max"] as const;
const MARGIN_KEYS = ["mean", "median", "share21Plus"] as const;

const style = (v: unknown, where: string): StyleTargets => {
	const raw = record(v, where);
	return {
		teams: positive(raw["teams"], `${where}.teams`),
		...fields(raw, where, STYLE_NUMBERS, num),
		passShare: fields(raw["passShare"], `${where}.passShare`, PASS_KEYS, num),
		margin: fields(raw["margin"], `${where}.margin`, MARGIN_KEYS, num),
	};
};

const parseTargets = (v: unknown): Targets => {
	const raw = record(v, "the root");
	const college = seasons(raw["seasons"], "seasons");
	return {
		seasons: college,
		sources: list(raw["sources"], "sources").map((s, i) =>
			str(s, `sources.${i}`),
		),
		draft: draft(raw["draft"], "draft"),
		style: style(raw["style"], "style"),
		styleBySeason: fields(
			raw["styleBySeason"],
			"styleBySeason",
			college.college.map(String),
			style,
		),
	};
};

export const loadTargets = (
	text: string = readFileSync(TARGETS_FILE, "utf8"),
): Targets => parseTargets(JSON.parse(text));
