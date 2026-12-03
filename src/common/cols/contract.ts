import { type ColTable, HIGH_FIRST } from "./types.ts";

export const contractCols = {
	Contract: { ...HIGH_FIRST },
	Exp: { sortType: "number" },
	Salary: { ...HIGH_FIRST },
} as const satisfies ColTable;
