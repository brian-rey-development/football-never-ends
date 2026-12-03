import { PHASE } from "../../../../common/constants.ts";
import g from "../../../util/g.ts";
import { collegePhase } from "../ports/enabled.ts";

let generatedClassesKept = false;

// For the test that plays a living college world beside a pro season and asks that the pro season is the one it would have been. The two can only be compared while the generator still supplies the draft classes.
export const keepGeneratedClasses = (keep: boolean) => {
	const previous = generatedClassesKept;
	generatedClassesKept = keep;
	return () => {
		generatedClassesKept = previous;
	};
};

export const collegeFeedsDraft = () =>
	g.get("collegeLeague") && !generatedClassesKept;

// The college league supplies every class whose college season has not ended. Once that season is over the class is what the pro league holds, and the generator fills the rest of it, which is the share that comes from small schools.
export const classComesFromCollege = (draftYear: number) =>
	collegeFeedsDraft() &&
	(draftYear > g.get("season") || collegePhase() <= PHASE.PLAYOFFS);
