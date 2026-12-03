import { PHASE } from "./constants.ts";
import type { Phase } from "./types/phase.ts";

// Probably this logic should be used in GameSim too, cause it is the same there
const allowForceTie = ({
	homeTid,
	awayTid,
	ties,
	phase,
}: {
	homeTid: number;
	awayTid: number;
	ties: boolean;
	phase: Phase;
}) => {
	if (!ties) {
		return false;
	}

	if (phase === PHASE.PLAYOFFS) {
		return false;
	}

	return true;
};

export default allowForceTie;
