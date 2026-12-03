import { type ColTable, HIGH_FIRST, LOW_FIRST } from "../types.ts";

export const generalStatCols = {
	"stat:gp": { ...HIGH_FIRST, title: "G" },
	"stat:gs": { ...HIGH_FIRST, title: "GS" },
	"stat:jerseyNumber": { ...LOW_FIRST, title: "#" },
	"stat:min": { ...HIGH_FIRST, title: "MP" },
	"stat:mov": { ...HIGH_FIRST, title: "MOV" },
	"stat:diff": { ...HIGH_FIRST, title: "Diff" },
	"stat:yearsWithTeam": { ...HIGH_FIRST, title: "YWT" },
	"stat:score": { ...HIGH_FIRST, title: "Score" },
	"stat:fmb": { ...HIGH_FIRST, title: "Fmb" },
	"stat:fmbLost": { ...HIGH_FIRST, title: "FL" },
	"stat:fp": { ...HIGH_FIRST, title: "FP" },
	"stat:pen": { ...HIGH_FIRST, title: "Pen" },
	"stat:penYds": { ...HIGH_FIRST, title: "Yds" },
	"stat:keyStats": {
		sortSequence: ["desc", "asc"],
		sortType: "string",
		title: "Stats",
	},
	"stat:av": { ...HIGH_FIRST, title: "AV" },
} as const satisfies ColTable;
