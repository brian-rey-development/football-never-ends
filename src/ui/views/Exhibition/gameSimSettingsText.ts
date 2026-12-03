import { copy } from "../../copy.ts";
import type { ExhibitionLeague, ExhibitionTeamAndSettings } from "./types.ts";

export const gameSimSettingsText = (
	entry: ExhibitionTeamAndSettings | undefined,
	leagues: ExhibitionLeague[] | undefined,
) => {
	if (!entry) {
		return copy.exhibition.loading;
	}

	const league = entry.league;
	return leagues?.find((league2) => league2.lid === league.lid)?.name ?? "???";
};
