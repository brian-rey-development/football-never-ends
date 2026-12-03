import { idb } from "../../db/idb.ts";

const cancel = async (pid: number) => {
	await idb.cache.negotiations.delete(pid);
};

export default cancel;
