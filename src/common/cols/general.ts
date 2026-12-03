import { type ColTable, HIGH_FIRST } from "./types.ts";

export const generalCols = {
	"": { sortSequence: ["desc", "asc"] },
	"#": {},
	"%": { ...HIGH_FIRST },
	Actions: {},
	Games: { ...HIGH_FIRST },
	Note: {},
	Playoffs: {},
	Score: {},
	Season: { ...HIGH_FIRST },
} as const satisfies ColTable;
