import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";

const getName = async () => {
	const l = await idb.meta.get("leagues", g.get("lid"));
	if (l) {
		return l.name;
	}

	return "Unknown league";
};

export default getName;
