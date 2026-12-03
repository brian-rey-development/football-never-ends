import type { TeamNum } from "@fne/football";
import type { Event } from "./types.ts";

// This is designed to stop at the end of the previous possession, so you can see the prior drive leading up to it. Only exception is the start of a new quarter/overtime, because the drive is cleared before that.
// This ignores the possibility of penalties, which can delay or overturn the change of possession. I think that's fine, most people are probably interested in potential changes of possession too.
export const isPossessionChange = (e: Event) => {
	const { safety, twoPointConversionTeam } = e as {
		safety?: boolean;
		twoPointConversionTeam?: TeamNum;
	};

	return (
		((e.type === "quarter" || e.type === "overtime") && e.startsWithKickoff) ||
		e.type === "punt" ||
		e.type === "interception" ||
		(e.type === "fumbleRecovery" && e.lost) ||
		e.type === "turnoverOnDowns" ||
		e.type === "fieldGoal" ||
		e.type === "extraPoint" ||
		!!safety ||
		twoPointConversionTeam !== undefined ||
		// Needed for failed 2 point conversions that end with an event without twoPointConversionTeam, like an incomplete pass
		e.type === "twoPointConversionFailed"
	);
};
