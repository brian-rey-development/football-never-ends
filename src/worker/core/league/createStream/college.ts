import { idb } from "../../../db/idb.ts";
import {
	commitPending,
	joinFlush,
	importCollege,
	type CollegeExport,
} from "../../college/index.ts";

// The file's college world goes into the same save as the league's finishing touches, so a new league never exists without the college world its file carried. The commit after it covers a league that is not saving automatically
export const saveWithCollege = async (data: CollegeExport | undefined) => {
	if (data) {
		await importCollege(data);
		joinFlush();
	}
	await idb.cache.flush();
	await commitPending();
};
