import local from "../../../util/local.ts";
import type { TeamTraits } from "../../executive/index.ts";

// A team unsure about a player it would receive values him a little below its best guess, because a trade it regrets costs more than one it is pleased by. The discount is in z-score units, so the same constants fit every sport. A minimum-scouting team's typical discount is about 0.06 in football (2.5 ovr points of error against a league std of 11) and 0.04 in basketball (1.7 against 10), so the 0.15 cap is rarely reached.
export const RISK_AVERSION = 0.25;
export const MAX_RISK_DISCOUNT = 0.15;

export const getRiskDiscount = (
	ovrSd: number,
	riskAversion = RISK_AVERSION,
) => {
	const zSd = ovrSd / local.playerOvrStd;
	return Math.min(riskAversion * zSd, MAX_RISK_DISCOUNT);
};

// The trait scales whatever base the calculator has, so a quick calculator, which has none, keeps none. At the trait center the ratio is exactly 1.
export const scaleRiskAversion = (
	base: number,
	teamTraits: TeamTraits | undefined,
) =>
	teamTraits ? base * (teamTraits.knobs.riskAversion / RISK_AVERSION) : base;
