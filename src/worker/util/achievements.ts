import type { Achievement } from "../../common/types/achievements.ts";
import { awardAchievements } from "./achievements/awardWins.ts";
import {
	draftAndPlayoffAchievements,
	finalSeasonAchievements,
} from "./achievements/draftAndPlayoffs.ts";
import { rosterAgeAchievements } from "./achievements/rosterAges.ts";
import { titleRunAchievements } from "./achievements/titleRuns.ts";

const achievements: Achievement[] = [
	...titleRunAchievements,
	...rosterAgeAchievements,
	...awardAchievements,
	...draftAndPlayoffAchievements,
	...finalSeasonAchievements,
];

export default achievements;
