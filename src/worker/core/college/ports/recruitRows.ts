import type { Rng } from "@fne/kernel";
import {
	generateClass,
	type Recruit,
	RECRUIT_RATING_SHIFT,
	type RatingShift,
	type PlanPosition,
} from "@fne/college";
import { PLAYER } from "../../../../common/constants.ts";
import type {
	PlayerBioInfoProcessed,
	PlayerWithoutKey,
} from "../../../../common/types/player.ts";
import generate from "../../player/generate.ts";
import { nameFromBioInfo } from "../../player/name.ts";
import { rateSync } from "./developSync.ts";

const RECRUIT_COUNTRY = "USA";

type Quota = Record<PlanPosition, number>;

// `season` is the first season the class plays. The pro rules the ports call take the same rng, so the whole class draws from one stream.
export const generateCollegeClass = (
	rng: Rng,
	quota: Quota,
	season: number,
	bioInfo: PlayerBioInfoProcessed,
	shift: RatingShift = RECRUIT_RATING_SHIFT,
): Recruit<PlayerWithoutKey>[] =>
	generateClass(rng, quota, season, shift, {
		create: (age, draftYear) => {
			const name = nameFromBioInfo(bioInfo, RECRUIT_COUNTRY, rng);
			return generate(PLAYER.COLLEGE, age, draftYear, false, name, rng);
		},
		rate: (row) => rateSync(row, rng),
	});
