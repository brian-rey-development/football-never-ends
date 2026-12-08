import { boxMullerWith } from "@fne/kernel";
import g from "../../../util/g.ts";
import {
	ATTRIBUTE_CENTER,
	ATTRIBUTE_SPREAD,
} from "../kernel/attributes/engine.ts";
import { talentRng } from "../kernel/rng.ts";
import type { TeamStaff } from "../kernel/staffContext.ts";

// Rating points in one standard deviation of misjudgment, for a coach one standard deviation below the norm. Set by hand so that only players within a few points of each other swap.
const TALENT_ERROR_OVR = 2;

// Nothing to add for a coach at the norm or better, which is how a neutral league and a team without a coach read, because a right order cannot be improved
export const talentErrorOf = ({ coach, coachTraits }: TeamStaff) => {
	const shortfall =
		(ATTRIBUTE_CENTER - coachTraits.talentEvaluation) / ATTRIBUTE_SPREAD;
	if (!coach || shortfall <= 0) {
		return undefined;
	}
	const seed = g.get("scoutingSeed");
	const season = g.get("season");
	return (pid: number) =>
		boxMullerWith(
			talentRng(seed, coach.eid, season, pid),
			0,
			TALENT_ERROR_OVR * shortfall,
		);
};
