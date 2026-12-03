import { type ColTable, HIGH_FIRST } from "../../../common/cols/types.ts";

export const frivolitiesTeamSeasonsCols = {
	"Rounds Won": { ...HIGH_FIRST },
	Seed: { sortType: "number" },
} as const satisfies ColTable;
