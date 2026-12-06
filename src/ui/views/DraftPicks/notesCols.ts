import { type ColTable, HIGH_FIRST } from "../../../common/cols/types.ts";

export const draftPicksCols = {
	"Power Ranking": { sortType: "number" },
	Trades: { ...HIGH_FIRST },
	Year: { sortType: "number" },
} as const satisfies ColTable;
