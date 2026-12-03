import { type ColTable, HIGH_FIRST } from "../../../common/cols/types.ts";

export const mostCols = {
	"# Jerseys": { ...HIGH_FIRST },
	"# Seasons": { ...HIGH_FIRST },
	"# Teams": { ...HIGH_FIRST },
	"# Trades": { ...HIGH_FIRST },
	Amount: { ...HIGH_FIRST },
	Born: { ...HIGH_FIRST },
	Died: { ...HIGH_FIRST },
	GOAT: { ...HIGH_FIRST },
	Injury: {},
	"Ovr Drop": { ...HIGH_FIRST },
	Prog: { ...HIGH_FIRST },
	"Rookie Ovr": { ...HIGH_FIRST },
} as const satisfies ColTable;
