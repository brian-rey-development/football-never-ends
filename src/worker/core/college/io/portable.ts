import { COLLEGE_PID_BASE } from "../../../../common/constants.ts";
import { isCollegePlayer } from "../../../../common/isCollegePlayer.ts";
import type { Player } from "../../../../common/types/player.ts";
import type { CollegeStoreName } from "../../../../common/storeDefs.ts";
import {
	forEachCollegePlayer,
	readWaitingPlayers,
	primePids,
	readAllRecords,
	stageRecord,
} from "./db.ts";
import * as pending from "./pending.ts";

export const COLLEGE_EXPORT_VERSION = 1;

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

export type CollegeExport = {
	version: 1;
	teams: JsonObject[];
	seasons: JsonObject[];
	weeks: JsonObject[];
	rosters: JsonObject[];
	players: JsonObject[];
};

const PARTS = ["teams", "seasons", "weeks", "rosters", "players"] as const;

const TYPED_ARRAYS = {
	Uint8Array,
	Uint16Array,
	Int32Array,
	Float32Array,
	Float64Array,
};

type TypedArrayTag = keyof typeof TYPED_ARRAYS;
type TypedArray = InstanceType<(typeof TYPED_ARRAYS)[TypedArrayTag]>;

const TAGS = Object.keys(TYPED_ARRAYS) as TypedArrayTag[];

const isTypedArray = (value: unknown): value is TypedArray =>
	TAGS.some((tag) => value instanceof TYPED_ARRAYS[tag]);

const tagOf = (array: TypedArray): TypedArrayTag =>
	TAGS.find((tag) => array instanceof TYPED_ARRAYS[tag])!;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isTagged = (value: Record<string, unknown>) => {
	const keys = Object.keys(value);
	return (
		keys.length === 2 && keys.includes("type") && Array.isArray(value.data)
	);
};

const mapValues = (
	object: Record<string, unknown>,
	change: (value: unknown) => unknown,
) =>
	Object.fromEntries(
		Object.entries(object).map(([key, value]) => [key, change(value)]),
	);

export const encodeTypedArrays = (value: unknown): unknown => {
	if (isTypedArray(value)) {
		return { type: tagOf(value), data: Array.from(value) };
	}
	if (Array.isArray(value)) {
		return value.map(encodeTypedArrays);
	}
	return isPlainObject(value) ? mapValues(value, encodeTypedArrays) : value;
};

const decodeTagged = (value: { type?: unknown; data?: unknown }) => {
	const tag = value.type as TypedArrayTag;
	if (!TAGS.includes(tag)) {
		throw new Error(`Unknown typed array type "${String(value.type)}"`);
	}
	return TYPED_ARRAYS[tag].from(value.data as number[]);
};

export const decodeTypedArrays = (value: unknown): unknown => {
	if (Array.isArray(value)) {
		return value.map(decodeTypedArrays);
	}
	if (!isPlainObject(value)) {
		return value;
	}
	return isTagged(value)
		? decodeTagged(value)
		: mapValues(value, decodeTypedArrays);
};

const encodeAll = (records: unknown[]) =>
	encodeTypedArrays(records) as JsonObject[];

const readStore = async (store: CollegeStoreName) =>
	encodeAll(await readAllRecords(store));

const readPlayers = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => rows.push(...batch));
	return encodeAll([...rows, ...(await readWaitingPlayers())]);
};

export const exportCollege = async (): Promise<CollegeExport | undefined> => {
	const teams = await readStore("collegeTeams");
	if (teams.length === 0) {
		return undefined;
	}
	return {
		version: COLLEGE_EXPORT_VERSION,
		teams,
		seasons: await readStore("collegeSeasons"),
		weeks: await readStore("collegeWeeks"),
		rosters: await readStore("collegeRosters"),
		players: await readPlayers(),
	};
};

// A file holds no Infinity, so a player who has not retired comes back from it as null
const restoreInfinity = (p: Player): Player =>
	(p.retiredYear as number | null) === null
		? { ...p, retiredYear: Infinity }
		: p;

const checkPlayers = (players: Player[]) => {
	for (const p of players) {
		if (!isCollegePlayer(p) || p.pid < COLLEGE_PID_BASE) {
			throw new Error(`Row ${p.pid} is not a college player`);
		}
	}
};

const highest = (values: number[]) =>
	values.reduce((most, value) => Math.max(most, value), COLLEGE_PID_BASE);

// Rows keep the pid they were exported with, so the records that refer to them stay true. The season documents say which pids were ever given, and a player who left has no row to say so.
const stagePlayersKeepingPids = (players: Player[], marked: number[]) => {
	pending.addRows(players);
	const next = Math.max(
		pending.knownNextPid() ?? COLLEGE_PID_BASE,
		highest(players.map((p) => p.pid + 1)),
		highest(marked),
	);
	pending.setNextPid(next);
};

const stageAll = <S extends CollegeStoreName>(store: S, records: unknown[]) => {
	for (const record of decodeTypedArrays(records) as Parameters<
		typeof stageRecord<S>
	>[1][]) {
		stageRecord(store, record);
	}
};

const checkShape = (data: CollegeExport) => {
	if (data.version !== COLLEGE_EXPORT_VERSION) {
		throw new Error(`Unknown college export version ${String(data.version)}`);
	}
	for (const part of PARTS) {
		if (!Array.isArray(data[part])) {
			throw new Error(`The college export has no list of ${part}`);
		}
	}
};

// Everything is staged in one step after the wait, so a save holds the whole world or none of it
export const importCollege = async (data: CollegeExport) => {
	checkShape(data);
	const players = (decodeTypedArrays(data.players) as Player[]).map(
		restoreInfinity,
	);
	checkPlayers(players);
	await primePids();
	const marked = data.seasons.map((doc) => Number(doc.nextPid) || 0);
	stageAll("collegeTeams", data.teams);
	stageAll("collegeSeasons", data.seasons);
	stageAll("collegeWeeks", data.weeks);
	stageAll("collegeRosters", data.rosters);
	stagePlayersKeepingPids(players, marked);
};
