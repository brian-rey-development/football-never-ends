import college from "../college/index.ts";
import { yearsOwed } from "./restoreGeneratedClasses.ts";

export const promoteCollegeClass = () => college.draft.promoteCollegeClass();

export const enterUndraftedCollegeClass = () =>
	college.draft.enterUndraftedCollegeClass();

export const leaveClassesToCollege = () =>
	college.draft.leaveClassesToCollege(yearsOwed());
