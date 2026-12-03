import { deleteDB } from "@dumbmatter/idb";
import { resetExecutiveState } from "../executive/index.ts";
import { resetScoutingState } from "../scouting/estimate/liveEstimator.ts";
import { close } from "./close.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import logEvent from "../../util/logEvent.ts";

const remove = async (lid: number) => {
	if (g.get("lid") === lid) {
		await close();
	}

	resetExecutiveState();
	resetScoutingState();
	await idb.meta.delete("leagues", lid);
	await deleteDB(`league${lid}`, {
		blocked() {
			logEvent({
				type: "error",
				text: "Please close any other open tabs.",
				saveToDb: false,
			});
		},
	});
};

export default remove;
