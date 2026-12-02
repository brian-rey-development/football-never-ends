import { getGamesPlayed } from "./playtime.ts";
import { PUBLIC_TID, type Purpose, type ScoutingPlayer } from "./types.ts";
import type { ScoutingWorld } from "./world.ts";

// Everything a context is made from, as a flat list. Two lists that are equal mean the context built from the first is the context the second would build, so a context is only worked out again when something it reads has changed. The functions that write the list are the one place that says what that is.
type Stamp = unknown[];

// Takes the values of a stamp either into a list or against a list that was kept, which builds nothing and is what almost every lookup does
type Reader = {
	kept: readonly unknown[] | undefined;
	list: Stamp;
	index: number;
	same: boolean;
};

const reader: Reader = { kept: undefined, list: [], index: 0, same: true };

const take = (value: unknown) => {
	if (reader.kept === undefined) {
		reader.list.push(value);
		return;
	}
	if (!Object.is(reader.kept[reader.index], value)) {
		reader.same = false;
	}
	reader.index += 1;
};

const startComparing = (kept: readonly unknown[]) => {
	reader.kept = kept;
	reader.index = 0;
	reader.same = true;
};

const startListing = () => {
	const list: Stamp = [];
	reader.kept = undefined;
	reader.list = list;
	return list;
};

const isSameAsKept = () => reader.same && reader.index === reader.kept?.length;

const SAME = Symbol("same");

// Reads the stamp against the kept one, and gives the list of a stamp that is not the kept one
const readAgainst = (
	kept: readonly unknown[] | undefined,
	write: () => void,
): Stamp | typeof SAME => {
	if (kept !== undefined) {
		startComparing(kept);
		write();
		if (isSameAsKept()) {
			return SAME;
		}
	}
	const list = startListing();
	write();
	return list;
};

const NO_AI_REPORTS = "no ai reports";
const USER_REPORTS = "user reports";
const AI_REPORTS = "ai reports";

// What the league and the scouting seed say, which every context reads
const takeLeague = (world: ScoutingWorld) => {
	take(world.lid);
	take(world.season);
	take(world.phase);
	take(world.startingSeason);
	take(world.numGames);
	take(world.scoutingSeed);
};

// What the facts of a player and the seasons he played are made of. A player's rows are changed in place, so every row is read.
const takePlayer = (p: ScoutingPlayer) => {
	take(p.pid);
	take(p.firstName);
	take(p.lastName);
	take(p.born.year);
	take(p.draft.year);
	take(p.tid);
	take(p.stats.length);
	for (const row of p.stats) {
		take(row.season);
		take(row.tid);
		take(row.playoffs ? 1 : 0);
		take(getGamesPlayed(row));
	}
	const injuries = p.injuries ?? [];
	take(injuries.length);
	for (const injury of injuries) {
		take(injury.season);
		take(injury.games);
	}
};

// An entry of a league file can be anything, and one that is not an object is dropped whatever it is
const takeAiEntry = (entry: unknown) => {
	if (typeof entry !== "object" || entry === null) {
		take(null);
		take(null);
		take(null);
		take(null);
		return;
	}
	take(Reflect.get(entry, "season"));
	take(Reflect.get(entry, "precision"));
	take(Reflect.get(entry, "count"));
	take(Reflect.get(entry, "first"));
};

// What a team has been told about a player, the reports it asked for when the user picks its scouts, and the reports its own scouts made
const takeReports = (
	p: ScoutingPlayer,
	perspectiveTid: number,
	userPerspective: boolean,
	controls: boolean,
) => {
	if (perspectiveTid === PUBLIC_TID) {
		return;
	}
	if (userPerspective) {
		take(USER_REPORTS);
		for (const report of p.scoutingReports ?? []) {
			if (report.tid === perspectiveTid) {
				take(report.precision);
				take(report.deliveredSeason);
			}
		}
	}
	if (controls) {
		return;
	}
	const stored: unknown = p.aiScoutingReports?.[perspectiveTid];
	if (!Array.isArray(stored)) {
		take(NO_AI_REPORTS);
		return;
	}
	take(AI_REPORTS);
	take(stored.length);
	for (const entry of stored) {
		takeAiEntry(entry);
	}
};

type Slot<T> = {
	scoutingLevel: number;
	userPerspective: boolean;
	controls: boolean;
	reports: Stamp;
	value: T;
};

// A player's slots are for the stamp of the player they were built under, which is shared by all of them
type PlayerRecord<T> = { stamp: Stamp; slots: Map<number, Slot<T>> };

const NO_REPORTS: Stamp = [];

const keepReports = (reports: Stamp | typeof SAME, slot?: Slot<unknown>) => {
	if (reports === SAME) {
		return slot?.reports ?? NO_REPORTS;
	}
	return reports.length === 0 ? NO_REPORTS : reports;
};

const AI_PURPOSE_BIT = 1;

// A slot holds the context and the keys made for it, which measured about 0.9 KB (BENCH_MEMORY), so this keeps what is held to about 90 MB however many players and teams are asked about. Players that are no longer used take their slots with them, so it is only reached by a league that keeps a great many of them in use, and then every slot is dropped and built again when it is next asked for.
export const MAX_SLOTS = 100_000;

const getSlotKey = (perspectiveTid: number, purpose: Purpose) =>
	perspectiveTid * 2 + (purpose === "ai" ? AI_PURPOSE_BIT : 0);

const takePlayerStamp = (p: ScoutingPlayer, world: ScoutingWorld) => {
	takeLeague(world);
	takePlayer(p);
};

type CacheState<T> = {
	records: WeakMap<ScoutingPlayer, PlayerRecord<T>>;
	slotCount: number;
};

const getRecord = <T>(
	state: CacheState<T>,
	world: ScoutingWorld,
	p: ScoutingPlayer,
) => {
	const known = state.records.get(p);
	const stamp = readAgainst(known?.stamp, () => takePlayerStamp(p, world));
	if (known !== undefined && stamp === SAME) {
		return known;
	}
	const record: PlayerRecord<T> = {
		stamp: stamp === SAME ? [] : stamp,
		slots: new Map(),
	};
	state.records.set(p, record);
	return record;
};

type SlotQuery = {
	reports: Stamp | typeof SAME;
	scoutingLevel: number;
	userPerspective: boolean;
	controls: boolean;
};

const isSlotCurrent = <T>(
	slot: Slot<T> | undefined,
	{ reports, scoutingLevel, userPerspective, controls }: SlotQuery,
): slot is Slot<T> =>
	slot !== undefined &&
	reports === SAME &&
	slot.scoutingLevel === scoutingLevel &&
	slot.userPerspective === userPerspective &&
	slot.controls === controls;

type BuildContext<T> = (
	p: ScoutingPlayer,
	perspectiveTid: number,
	scoutingLevel: number,
	purpose: Purpose,
) => T;

const lookupContext = <T>(
	state: CacheState<T>,
	world: ScoutingWorld,
	build: BuildContext<T>,
	maxSlots: number,
	p: ScoutingPlayer,
	perspectiveTid: number,
	scoutingLevel: number,
	purpose: Purpose,
): T => {
	if (state.slotCount >= maxSlots) {
		state.records = new WeakMap();
		state.slotCount = 0;
	}
	const record = getRecord(state, world, p);
	const userPerspective = world.userTids.includes(perspectiveTid);
	const controls = userPerspective && world.userControlsTeam(perspectiveTid);
	const slotKey = getSlotKey(perspectiveTid, purpose);
	const slot = record.slots.get(slotKey);
	const reports = readAgainst(slot?.reports, () =>
		takeReports(p, perspectiveTid, userPerspective, controls),
	);
	const query: SlotQuery = {
		reports,
		scoutingLevel,
		userPerspective,
		controls,
	};
	if (isSlotCurrent(slot, query)) {
		return slot.value;
	}
	const value = build(p, perspectiveTid, scoutingLevel, purpose);
	state.slotCount += 1;
	record.slots.set(slotKey, {
		scoutingLevel,
		userPerspective,
		controls,
		reports: keepReports(reports, slot),
		value,
	});
	return value;
};

// The same player is asked about for the same team again and again, by every pass over the league, and what is asked about is rarely changed since the last time. Reading what it was made from is a good deal cheaper than making it, and builds nothing, so a context that is still good is handed back as the very same object, which also lets what is kept alongside it stay.
export const createContextCache = <T>(
	world: ScoutingWorld,
	build: BuildContext<T>,
	maxSlots = MAX_SLOTS,
) => {
	const state: CacheState<T> = { records: new WeakMap(), slotCount: 0 };

	return (
		p: ScoutingPlayer,
		perspectiveTid: number,
		scoutingLevel: number,
		purpose: Purpose,
	): T =>
		lookupContext(
			state,
			world,
			build,
			maxSlots,
			p,
			perspectiveTid,
			scoutingLevel,
			purpose,
		);
};
