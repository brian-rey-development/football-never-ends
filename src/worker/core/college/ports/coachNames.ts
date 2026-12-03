import type { Rng } from "@fne/kernel";
import type { PlayerBioInfoProcessed } from "../../../../common/types/player.ts";
import { nameFromBioInfo } from "../../player/name.ts";

const COACH_COUNTRY = "USA";

// A coach is named only when a regime is created, so the name is drawn when the rules ask for it
export const coachNamer = (bioInfo: PlayerBioInfoProcessed, rng: Rng) => () => {
	const { firstName, lastName } = nameFromBioInfo(bioInfo, COACH_COUNTRY, rng);
	return `${firstName} ${lastName}`;
};
