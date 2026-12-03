import type {
	OwnerObjective,
	OwnerPlan,
	OwnerTraits,
} from "../../../../common/executiveTypes.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import { metEveryObjective } from "./objectives.ts";
import { sdsFrom } from "./traitScale.ts";

// The summed mood at which the user's owner fires the GM
export const FIRED_TOTAL = -1;
// Three quarters of one missed postseason (0.2) per standard deviation of patience, so a patient owner gives noticeably more rope and a hasty one less
const PATIENCE_FIRE = 0.15;
// An owner who agreed to a rebuild accepts a mood about two bad seasons lower, since a rebuild gives up wins for years the owner has already said to expect
export const REBUILD_CUSHION = 0.3;

export const fireThreshold = (owner: OwnerTraits, plan?: OwnerPlan) =>
	FIRED_TOTAL -
	PATIENCE_FIRE * sdsFrom(owner.patience) -
	(plan === "rebuild" ? REBUILD_CUSHION : 0);

// A season with a playoff spot and every goal reached is never one an owner fires after, whatever the mood has sunk to
export const shieldedBySeason = (
	season: Pick<TeamSeason, "playoffRoundsWon"> & {
		ownerObjectives?: readonly OwnerObjective[];
	},
) =>
	season.playoffRoundsWon >= 0 &&
	metEveryObjective(season.ownerObjectives ?? []);
