import type { PlayerRatings } from "@fne/football";
import type {
	Player,
	ScoutingReport,
} from "../../../../common/types/player.ts";
import type { LeagueDB } from "../../../../common/leagueDb.ts";
import {
	COLLEGE_STORE_NAMES,
	type CollegeStoreName,
} from "../../../../common/storeDefs.ts";

// What the user may change on a college player. They are cleared by removing the key, as on a pro row.
const USER_KEYS = ["watch", "note", "noteBool"] as const;
type UserKey = (typeof USER_KEYS)[number];

export type CollegePatch = {
	appendRatings?: PlayerRatings;
	appendReport?: ScoutingReport;
	set?: Partial<
		Pick<
			Player,
			| "weight"
			| "pos"
			| "college"
			| "collegeCareer"
			| "injury"
			| "injuries"
			| "jerseyNumber"
			| UserKey
		>
	>;
	clear?: readonly UserKey[];
};

export type CollegeRecord<S extends CollegeStoreName> = LeagueDB[S]["value"];
export type CollegeKey = number | number[];

type Records = { [S in CollegeStoreName]: Map<string, CollegeRecord<S>> };
// Keys of records to remove from the database, by their text. A key is staged as a record or as gone, never both.
type Gone = Record<CollegeStoreName, Map<string, CollegeKey>>;

export type Layer = {
	rows: Map<number, Player>;
	patches: Map<number, CollegePatch[]>;
	deletes: Set<number>;
	records: Records;
	gone: Gone;
};

const KEY_PATHS: Record<CollegeStoreName, string[]> = {
	collegeTeams: ["ctid"],
	collegeSeasons: ["season"],
	collegeWeeks: ["season", "week"],
	collegeRosters: ["season"],
};

const emptyRecords = () =>
	Object.fromEntries(
		COLLEGE_STORE_NAMES.map((store) => [store, new Map()]),
	) as Records;

const emptyGone = () =>
	Object.fromEntries(
		COLLEGE_STORE_NAMES.map((store) => [store, new Map()]),
	) as Gone;

const emptyLayer = (): Layer => ({
	rows: new Map(),
	patches: new Map(),
	deletes: new Set(),
	records: emptyRecords(),
	gone: emptyGone(),
});

// A commit moves `current` to `flight` and writes it. Changes staged while it is being written go to a new `current`, and reads see the stored row through both.
const state = {
	flight: undefined as Layer | undefined,
	current: emptyLayer(),
	nextPid: undefined as number | undefined,
	epoch: 0,
};

const layers = () =>
	state.flight ? [state.flight, state.current] : [state.current];

const keyText = (key: CollegeKey) => JSON.stringify([key].flat());

const keyField = (record: object, field: string) => {
	const value: unknown = Reflect.get(record, field);
	return value as number;
};

const recordKey = <S extends CollegeStoreName>(
	store: S,
	record: CollegeRecord<S>,
) => keyText(KEY_PATHS[store].map((field) => keyField(record, field)));

const withRatings = (
	ratings: Player["ratings"],
	added: PlayerRatings,
): Player["ratings"] => {
	const kept =
		ratings.at(-1)?.season === added.season ? ratings.slice(0, -1) : ratings;
	const [first = added, ...rest] = [...kept, added];
	return [first, ...rest];
};

const withReport = (p: Player, report: ScoutingReport | undefined) =>
	report ? { scoutingReports: [...(p.scoutingReports ?? []), report] } : {};

const without = (p: Player, keys: readonly UserKey[] = []): Player => {
	const row = { ...p };
	for (const key of keys) {
		delete row[key];
	}
	return row;
};

const applyPatch = (p: Player, patch: CollegePatch): Player =>
	without(
		{
			...p,
			...patch.set,
			...withReport(p, patch.appendReport),
			ratings: patch.appendRatings
				? withRatings(p.ratings, patch.appendRatings)
				: p.ratings,
		},
		patch.clear,
	);

export const applyPatches = (p: Player, patches: CollegePatch[] = []) =>
	patches.reduce(applyPatch, p);

const viewThrough = (layer: Layer, pid: number, below: Player | undefined) => {
	if (layer.deletes.has(pid)) {
		return undefined;
	}
	const row = layer.rows.get(pid) ?? below;
	return row && applyPatches(row, layer.patches.get(pid));
};

export const viewPlayer = (pid: number, stored: Player | undefined) =>
	layers().reduce((row, layer) => viewThrough(layer, pid, row), stored);

export const stagedPids = () => {
	const pids = layers().flatMap((layer) => [...layer.rows.keys()]);
	return pids.filter((pid) => viewPlayer(pid, undefined) !== undefined);
};

export const knownNextPid = () => state.nextPid;

export const setNextPid = (pid: number) => {
	state.nextPid = pid;
};

export const reservePids = (first: number, count: number) => {
	state.nextPid = first + count;
	return Array.from({ length: count }, (_, i) => first + i);
};

export const addRows = (rows: Player[]) => {
	for (const row of rows) {
		state.current.rows.set(row.pid, row);
	}
};

const pushPatch = (layer: Layer, pid: number, patch: CollegePatch) => {
	const row = layer.rows.get(pid);
	if (row) {
		layer.rows.set(pid, applyPatch(row, patch));
		return;
	}
	layer.patches.set(pid, [...(layer.patches.get(pid) ?? []), patch]);
};

export const addPatch = (pid: number, patch: CollegePatch) =>
	pushPatch(state.current, pid, patch);

const markDeleted = (layer: Layer, pid: number) => {
	layer.patches.delete(pid);
	if (!layer.rows.delete(pid)) {
		layer.deletes.add(pid);
	}
};

export const addDeletes = (pids: readonly number[]) => {
	for (const pid of pids) {
		markDeleted(state.current, pid);
	}
};

const setRecord = <S extends CollegeStoreName>(
	layer: Layer,
	store: S,
	record: CollegeRecord<S>,
) => {
	const key = recordKey(store, record);
	layer.gone[store].delete(key);
	layer.records[store].set(key, record);
};

const setGone = (layer: Layer, store: CollegeStoreName, key: CollegeKey) => {
	layer.records[store].delete(keyText(key));
	layer.gone[store].set(keyText(key), key);
};

export const addRecord = <S extends CollegeStoreName>(
	store: S,
	record: CollegeRecord<S>,
) => setRecord(state.current, store, record);

export const addRecordDelete = (store: CollegeStoreName, key: CollegeKey) =>
	setGone(state.current, store, key);

// The layer that last said something about the key decides
const lastWord = (store: CollegeStoreName, key: CollegeKey) =>
	layers().findLast(
		(layer) =>
			layer.records[store].has(keyText(key)) ||
			layer.gone[store].has(keyText(key)),
	);

export const pendingRecord = <S extends CollegeStoreName>(
	store: S,
	key: CollegeKey,
): CollegeRecord<S> | undefined =>
	lastWord(store, key)?.records[store].get(keyText(key));

export const recordGone = (store: CollegeStoreName, key: CollegeKey) =>
	lastWord(store, key)?.gone[store].has(keyText(key)) ?? false;

export const pendingRecords = <S extends CollegeStoreName>(store: S) => {
	const merged = new Map<string, CollegeRecord<S>>();
	for (const layer of layers()) {
		for (const key of layer.gone[store].keys()) {
			merged.delete(key);
		}
		for (const [key, record] of layer.records[store]) {
			merged.set(key, record);
		}
	}
	return merged;
};

// Keys of stored records that a commit will remove
export const goneKeys = (store: CollegeStoreName) => {
	const gone = new Set<string>();
	for (const layer of layers()) {
		for (const key of layer.gone[store].keys()) {
			gone.add(key);
		}
		for (const key of layer.records[store].keys()) {
			gone.delete(key);
		}
	}
	return gone;
};

export const storedRecordKey = recordKey;

const isEmpty = (layer: Layer) =>
	layer.rows.size === 0 &&
	layer.patches.size === 0 &&
	layer.deletes.size === 0 &&
	COLLEGE_STORE_NAMES.every(
		(store) => layer.records[store].size + layer.gone[store].size === 0,
	);

export const hasPending = () => !layers().every(isEmpty);

const patchCount = (layer: Layer) =>
	[...layer.patches.values()].reduce((sum, list) => sum + list.length, 0);

const recordCount = (layer: Layer) =>
	COLLEGE_STORE_NAMES.reduce(
		(sum, store) => sum + layer.records[store].size + layer.gone[store].size,
		0,
	);

const sizeOf = (layer: Layer) =>
	layer.rows.size + patchCount(layer) + layer.deletes.size + recordCount(layer);

// Rows, patches, deletes and records waiting for a commit, as a measure of what an unsaved league holds in memory
export const size = () =>
	layers().reduce((sum, layer) => sum + sizeOf(layer), 0);

export const takeFlight = () => {
	state.flight = state.current;
	state.current = emptyLayer();
	return state.flight;
};

export const landFlight = () => {
	state.flight = undefined;
};

const replay = (onto: Layer, later: Layer) => {
	for (const pid of later.deletes) {
		markDeleted(onto, pid);
	}
	for (const [pid, row] of later.rows) {
		onto.rows.set(pid, row);
	}
	for (const [pid, patches] of later.patches) {
		patches.forEach((patch) => pushPatch(onto, pid, patch));
	}
	for (const store of COLLEGE_STORE_NAMES) {
		for (const key of later.gone[store].values()) {
			setGone(onto, store, key);
		}
		for (const record of later.records[store].values()) {
			setRecord(onto, store, record);
		}
	}
};

// The write failed, so what was in flight is pending again, under whatever was staged meanwhile
export const returnFlight = () => {
	const flight = state.flight;
	if (flight) {
		replay(flight, state.current);
		state.current = flight;
		state.flight = undefined;
	}
};

// Counts discards, so work that started before one can tell that the state it was building on is gone
export const epoch = () => state.epoch;

export const reset = () => {
	state.epoch += 1;
	state.flight = undefined;
	state.current = emptyLayer();
	state.nextPid = undefined;
};
