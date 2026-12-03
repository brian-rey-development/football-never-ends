import { getInjurySeverity } from "@fne/football/scouting";
import type { Player } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import { isFuzzDisabled } from "../scouting/estimate/fuzz.ts";

// A team announces how long a player is out, but how much the injury cost him in ovr and pot is only known for its own players. For anyone else the stored drop would reveal the truth, and the difference between two estimates of rows in one season would show most of it, because the part of the error that persists cancels out. So outside players get a severity label and no numbers, unless estimates are exact.
export const getInjuryReport = (
	p: Player,
	injuryIndex: number,
	perspectiveTid: number,
) => {
	const injury = p.injuries[injuryIndex];
	if (!injury) {
		throw new RangeError(`Player ${p.pid} has no injury ${injuryIndex}`);
	}
	const severity = getInjurySeverity(injury.games, g.get("numGames"));
	if (isFuzzDisabled() || p.tid === perspectiveTid) {
		return { ovrDrop: injury.ovrDrop, potDrop: injury.potDrop, severity };
	}
	return { ovrDrop: undefined, potDrop: undefined, severity };
};

export const withInjuryReports = (p: Player, perspectiveTid: number) =>
	p.injuries.map((injury, i) => ({
		...injury,
		...getInjuryReport(p, i, perspectiveTid),
	}));
