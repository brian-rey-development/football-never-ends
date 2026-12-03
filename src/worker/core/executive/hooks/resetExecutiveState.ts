import { clearEvidenceCaches } from "../gm/evidence/clear.ts";
import { clearStaffContext } from "../kernel/staffContext.ts";
import { resetDayCursors } from "./advanceDay.ts";

// Every memo and cursor the executive code keeps between calls belongs to the league that was open, so closing or removing a league drops them all
export const resetExecutiveState = () => {
	clearEvidenceCaches();
	clearStaffContext();
	resetDayCursors();
};
