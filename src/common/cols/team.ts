import { type ColTable, HIGH_FIRST } from "./types.ts";

export const teamCols = {
	AvgAge: { sortType: "number", title: "Age" },
	Away: {},
	Conference: {},
	Division: {},
	Home: {},
	L: { ...HIGH_FIRST },
	PTS: { ...HIGH_FIRST },
	"PTS%": { ...HIGH_FIRST },
	Record: { sortType: "record" },
	T: { ...HIGH_FIRST },
	OTL: { ...HIGH_FIRST },
	Team: {},
	W: { ...HIGH_FIRST },
} as const satisfies ColTable;
