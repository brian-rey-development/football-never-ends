import type { GmTask } from "../../../common/officeTypes.ts";
import { idb } from "../../db/idb.ts";

// Open tasks first, newest first within each group, so what is left to do sits on top
const byOpenThenNewest = (a: GmTask, b: GmTask) =>
	Number(a.done) - Number(b.done) || b.id - a.id;

export const userTasks = async (tid: number) =>
	(await idb.cache.tasks.getAll())
		.filter((task) => task.tid === tid)
		.toSorted(byOpenThenNewest);
