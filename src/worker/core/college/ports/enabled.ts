import { PHASE } from "../../../../common/constants.ts";
import { actualPhase } from "../../../util/actualPhase.ts";
import g from "../../../util/g.ts";

// Read with hasOwn because a worker that has not loaded a league, such as one that only ran an exhibition game, has no such attribute
export const collegeOn = () =>
	Object.hasOwn(g, "collegeLeague") && g.get("collegeLeague");

// An expansion or fantasy draft holds a negative phase while it runs, and the phase it interrupted is in `nextPhase`. The college season goes on through it, so the phase that counts is the interrupted one.
export const collegePhase = () => actualPhase();

// The college season the pro calendar is in. Once the pro playoffs end the college season is over too, and the next one is being prepared.
export const currentSeason = () =>
	g.get("season") + (collegePhase() > PHASE.PLAYOFFS ? 1 : 0);
