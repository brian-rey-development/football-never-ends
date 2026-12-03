import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { PHASE } from "../../../common/constants.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

const updateProtectedPids = async (tid: number, protectedPids: number[]) => {
	const expansionDraft = helpers.deepCopy(g.get("expansionDraft"));
	if (
		g.get("phase") !== PHASE.EXPANSION_DRAFT ||
		expansionDraft.phase !== "protection"
	) {
		throw new Error("Invalid expansion draft phase");
	}

	expansionDraft.protectedPids[tid] = protectedPids;

	await setGameAttributes({ expansionDraft });
};

export default updateProtectedPids;
