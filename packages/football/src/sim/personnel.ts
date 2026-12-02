import type { Personnel } from "../playByPlay.ts";
import type { PlayersOnField } from "./types.ts";

const count = (field: PlayersOnField, ...positions: (keyof PlayersOnField)[]) =>
	positions.reduce((total, pos) => total + (field[pos]?.length ?? 0), 0);

export const personnelOf = (
	offense: PlayersOnField,
	defense: PlayersOnField,
): Personnel => ({
	off: `${count(offense, "RB")}${count(offense, "TE")}`,
	def: [
		count(defense, "DL"),
		count(defense, "LB"),
		count(defense, "CB", "S"),
	].join("-"),
});
