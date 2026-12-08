import type { Position as FieldPosition } from "@fne/field";
import {
	personnelOf,
	type PlayerGameSim,
	type PlayersOnField,
} from "@fne/football/sim";
import type { NormPosition } from "./ratingNorms.ts";

type Spot = {
	pos: FieldPosition;
	from: NormPosition;
};

type Want = Spot & { nth: number };

export type Fielded = Spot & { player: PlayerGameSim };

const want = (from: NormPosition, nth: number, pos?: FieldPosition): Want => ({
	from,
	nth,
	pos: pos ?? (from === "DL" ? "DE" : from),
});

const LINE = [0, 1, 2, 3, 4].map((nth) => want("OL", nth));
const BACKFIELD = [want("QB", 0), want("RB", 0)];

type Personnel = "11" | "21" | "22";

// Slots X, Z, then the slot receiver or fullback, then the tight end
const SKILL: Record<Personnel, Want[]> = {
	"11": [want("WR", 0), want("WR", 1), want("WR", 2), want("TE", 0)],
	"21": [want("WR", 0), want("WR", 1), want("RB", 1, "FB"), want("TE", 0)],
	"22": [want("WR", 0), want("TE", 1), want("RB", 1, "FB"), want("TE", 0)],
};

export const offenseGroup = (field: PlayersOnField): Personnel => {
	const group = personnelOf(field, {}).off;
	return group === "21" || group === "22" ? group : "11";
};

// A group the depth chart could not fill, through injuries, is covered by whoever else is on the field
const fill = (field: PlayersOnField, wants: readonly Want[]): Fielded[] => {
	const picked = wants.map(({ from, nth }) => field[from]?.[nth]);
	const spare = Object.values(field)
		.flat()
		.filter((p) => !picked.includes(p));
	return wants.map(({ pos, from }, i) => ({
		pos,
		from,
		player: picked[i] ?? spare.shift()!,
	}));
};

export const offenseSpots = (field: PlayersOnField): Fielded[] =>
	fill(field, [...BACKFIELD, ...SKILL[offenseGroup(field)], ...LINE]);

const count = (field: PlayersOnField, pos: NormPosition) =>
	field[pos]?.length ?? 0;

const secondLevel = (field: PlayersOnField, lineBackers: number): Want[] =>
	[
		...Array.from({ length: lineBackers }, (_, nth) => want("LB", nth)),
		want("CB", 2),
		want("CB", 3),
		want("S", 2),
	].slice(0, 3);

export const defenseSpots = (field: PlayersOnField): Fielded[] => {
	const threeMan = count(field, "DL") < 4;
	const lineBackers = count(field, "LB") - (threeMan ? 1 : 0);
	// With three linemen the last linebacker rushes from the fourth spot
	const edge = threeMan ? want("LB", lineBackers) : want("DL", 3);
	return fill(field, [
		want("DL", 0),
		want("DL", 1, "DT"),
		want("DL", 2, "DT"),
		edge,
		...secondLevel(field, Math.max(lineBackers, 0)),
		want("CB", 0),
		want("CB", 1),
		want("S", 0),
		want("S", 1),
	]);
};

export const offenseSlots = (field: PlayersOnField): PlayerGameSim[] =>
	offenseSpots(field).map(({ player }) => player);

export const defenseSlots = (field: PlayersOnField): PlayerGameSim[] =>
	defenseSpots(field).map(({ player }) => player);
