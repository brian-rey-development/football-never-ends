import { collegeFeedsDraft } from "../draft/fromCollege.ts";
import type { Player } from "../../../../common/types/player.ts";
import g from "../../../util/g.ts";
import { basePoolSize } from "../draft/poolSize.ts";
import { forEachCollegePlayer, readAllRecords, readRecord } from "./db.ts";
import { draftContextFor } from "./draftContext.ts";
import {
	type CollegeView,
	collegeViewOf,
	type DraftContext,
	expectedValues,
	publicBoard,
	type PublicEntry,
	type Standing,
} from "@fne/college";
import { collegeOn, currentSeason } from "../ports/enabled.ts";
import * as pending from "./pending.ts";
import { leagueCollegeSeed } from "./seed.ts";

// Market values expected at each slot of a draft, best first, by draft year
export type Projection = Map<number, number[]>;

// What a season's projections are worked out from, read once for all of its classes
type Basis = { view: CollegeView<Player>; context: DraftContext<Player> };

// Where a player stands on the board of the coming draft. Only a player the public expects to be in it has a rank.
export type BoardPlace = { standing: Standing; rank?: number };

export type DraftBoard = {
	season: number;
	// In the order a draft would take them, the players expected to return included
	entries: PublicEntry<Player>[];
	places: Map<number, BoardPlace>;
};

type Kept = {
	key: string;
	basis?: Promise<Basis | undefined>;
	years: Map<number, Promise<number[]>>;
	board?: Promise<DraftBoard>;
};

// The classes a pick can belong to while its players are in college
const CLASSES_AHEAD = 3;

let kept: Kept | undefined;

/** @internal test reset of module state */
export const resetProjection = () => {
	kept = undefined;
};

const collegeSeason = currentSeason;

// Ratings move once a year, at the offseason, so a projection holds for a college season
const keyOf = (season: number) =>
	`${pending.epoch()}|${season}|${g.get("numActiveTeams")}`;

const allPlayers = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const readBasis = async (season: number): Promise<Basis | undefined> => {
	const roster = await readRecord("collegeRosters", season);
	if (!roster) {
		return undefined;
	}
	const teams = await readAllRecords("collegeTeams");
	const players = await allPlayers();
	return {
		view: collegeViewOf(players, season, leagueCollegeSeed(), roster, teams),
		context: await draftContextFor(season),
	};
};

const keptFor = (season: number) => {
	if (kept?.key !== keyOf(season)) {
		kept = { key: keyOf(season), years: new Map() };
	}
	return kept;
};

const basisOf = (season: number) => {
	const current = keptFor(season);
	current.basis ??= readBasis(season);
	return current.basis;
};

const project = async (season: number, year: number) => {
	const basis = await basisOf(season);
	return basis
		? expectedValues(basis.view, year, basis.context, basePoolSize())
		: [];
};

// A season nobody could read, as when the world is still being built, is read again next time
const forgetIfEmpty = (season: number, year: number, values: number[]) => {
	const current = keptFor(season);
	if (values.length === 0) {
		current.years.delete(year);
		current.basis = undefined;
	}
};

const valuesOf = async (season: number, year: number) => {
	const { years } = keptFor(season);
	const waiting = years.get(year) ?? project(season, year);
	years.set(year, waiting);
	const values = await waiting.catch(() => []);
	if (years.get(year) === waiting) {
		forgetIfEmpty(season, year, values);
	}
	return values;
};

const EXPECTED_TO_RETURN: Standing = "return";

const placesOf = (entries: PublicEntry<Player>[]) => {
	const places = new Map<number, BoardPlace>();
	let rank = 0;
	for (const { p, standing } of entries) {
		const ranked = standing !== EXPECTED_TO_RETURN;
		rank += ranked ? 1 : 0;
		places.set(p.pid, ranked ? { standing, rank } : { standing });
	}
	return places;
};

const readBoard = async (season: number): Promise<DraftBoard> => {
	const basis = await basisOf(season);
	const entries = basis ? publicBoard(basis.view, basis.context) : [];
	return { season, entries, places: placesOf(entries) };
};

const boardOf = async (season: number) => {
	const current = keptFor(season);
	const waiting = (current.board ??= readBoard(season));
	const board = await waiting;
	if (board.entries.length === 0 && current.board === waiting) {
		current.board = undefined;
	}
	return board;
};

// The public board of the draft that follows the college season in play: who could be in it, in the order a draft would take them, and what is expected of each. Kept for the season, as the projections are.
export const draftBoard = (): Promise<DraftBoard> => {
	const season = collegeSeason();
	return collegeOn()
		? boardOf(season)
		: Promise.resolve({ season, entries: [], places: new Map() });
};

// Works out the classes of a college season before a trade asks for them. The season is named, since the pro phase may not have moved on yet when its rosters are set. A discard stops it, because each step after one would be filed under the league that follows with what was asked for the one before.
export const warmProjection = async (season: number) => {
	if (!collegeFeedsDraft()) {
		return;
	}
	const asked = pending.epoch();
	for (let ahead = 0; ahead < CLASSES_AHEAD; ahead++) {
		await valuesOf(season, season + ahead);
		if (pending.epoch() !== asked) {
			return;
		}
	}
	await boardOf(season);
};

// What the league expects of the classes still in college, for the systems that value a pick before its class exists. A certain leaver fills a slot, a player who may leave early fills part of one by his public outlook, and the small-school share counts at the worth of the class.
export const projectedValues = async (
	draftYears: readonly number[],
): Promise<Projection> => {
	const projection: Projection = new Map();
	if (!collegeFeedsDraft()) {
		return projection;
	}
	const season = collegeSeason();
	for (const year of draftYears.filter((y) => y >= season)) {
		const values = await valuesOf(season, year);
		if (values.length > 0) {
			projection.set(year, values);
		}
	}
	return projection;
};
