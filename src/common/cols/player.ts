import { type ColTable, HIGH_FIRST } from "./types.ts";

export const playerCols = {
	Acquired: {},
	Age: { sortType: "number" },
	College: {},
	Country: { sortType: "country" },
	"Draft Pick": { sortType: "number" },
	"Draft Round": { sortType: "number" },
	"Draft Year": { sortType: "number" },
	Experience: { ...HIGH_FIRST },
	Name: {},
	Ovr: { ...HIGH_FIRST },
	Pick: { sortType: "draftPick" },
	Pos: { sortType: "pos" },
	Pot: { ...HIGH_FIRST },
} as const satisfies ColTable;
