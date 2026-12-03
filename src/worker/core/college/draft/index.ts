import {
	enterUndraftedCollegeClass,
	moveToSmallSchools,
	promoteCollegeClass,
} from "./collegeClass.ts";
import {
	classComesFromCollege,
	collegeFeedsDraft,
	keepGeneratedClasses,
} from "./fromCollege.ts";
import { leaveClassesToCollege } from "./leaveClassesToCollege.ts";
import { basePoolSize, normalPoolSize } from "./poolSize.ts";
import { SMALL_SCHOOLS } from "./smallSchools.ts";

// What the pro league's draft asks of the college league
export default {
	basePoolSize,
	classComesFromCollege,
	collegeFeedsDraft,
	enterUndraftedCollegeClass,
	keepGeneratedClasses,
	leaveClassesToCollege,
	moveToSmallSchools,
	normalPoolSize,
	promoteCollegeClass,
	SMALL_SCHOOLS,
};
