import { type ColTable, HIGH_FIRST } from "../../../common/cols/types.ts";

export const teamGraphsCols = {
	"Avg Attendance": { ...HIGH_FIRST },
	Cash: { ...HIGH_FIRST },
	Coaching: { ...HIGH_FIRST },
	Facilities: { ...HIGH_FIRST },
	Health: { ...HIGH_FIRST },
	Payroll: { ...HIGH_FIRST },
	Pop: { ...HIGH_FIRST },
	Profit: { ...HIGH_FIRST },
	Revenue: { ...HIGH_FIRST },
	Scouting: { ...HIGH_FIRST },
	"Ticket Price": { ...HIGH_FIRST },
	"Team Rating": { ...HIGH_FIRST },
	"Team Rating (With Injuries)": { ...HIGH_FIRST },
	"Win%": { ...HIGH_FIRST },
} as const satisfies ColTable;
