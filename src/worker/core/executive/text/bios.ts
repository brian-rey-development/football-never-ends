import type { GameAttributesLeague } from "../../../../common/types/gameAttributes.ts";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import { loadNames } from "../../../util/loadNames.ts";

type Gender = GameAttributesLeague["gender"];

// Load the other gender first, so the module level name cache ends on the
// league gender and player generation does not have to reload it.
export const loadBios = async (
	leagueGender: Gender,
): Promise<Record<Gender, PlayerBioInfoProcessed>> => {
	const other = leagueGender === "female" ? "male" : "female";
	const otherBio = await loadNames({ gender: other });
	const leagueBio = await loadNames({ gender: leagueGender });
	return leagueGender === "female"
		? { female: leagueBio, male: otherBio }
		: { female: otherBio, male: leagueBio };
};
