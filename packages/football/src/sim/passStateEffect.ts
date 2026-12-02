import { NO_STATE_EFFECT, type PassStateEffect } from "./passModel.ts";
import { PASS_STATE_FIT } from "../generated/passStateFit.ts";
import { passStateIndex, type PassStateSituation } from "./passState.ts";

const EFFECTS: readonly PassStateEffect[] = PASS_STATE_FIT.map((cell) => ({
	airShift: cell.airShift,
	airScale: cell.airScale,
	completionShift: cell.completionShift,
	interceptionMultiplier: cell.interceptionMultiplier,
	yacShift: cell.yacShift,
}));

export const passStateEffect = (s: PassStateSituation): PassStateEffect => {
	const index = passStateIndex(s);
	return index === undefined ? NO_STATE_EFFECT : EFFECTS[index]!;
};
