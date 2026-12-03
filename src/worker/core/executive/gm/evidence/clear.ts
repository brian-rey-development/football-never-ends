import { clearLeagueEvidenceMemo } from "./league.ts";
import { clearSeasonFacts } from "./seasonFacts.ts";

// For every write that changes events or rosters outside what the memos key on, such as an undone trade or deleted old data
export const clearEvidenceCaches = () => {
	clearSeasonFacts();
	clearLeagueEvidenceMemo();
};
